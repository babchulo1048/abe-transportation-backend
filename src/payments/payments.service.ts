import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { SquareService } from './square.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentStatus } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { NotificationsService } from '../notifications/notifications.service';
import { PaypalService } from './paypal.service'; // NEW
import { CapturePaypalOrderDto } from './dto/capture-paypal-order.dto'; // NEW
import { ChargeAccountDto } from './dto/charge-account.dto'; // NEW

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private prisma: PrismaService,
    private squareService: SquareService,
    private paypalService: PaypalService,
    private configService: ConfigService,
    private notificationsService: NotificationsService,
  ) {}

  getSquareApplicationId(): string {
    return this.configService.get<string>('SQUARE_APPLICATION_ID') || '';
  }

  getSquareLocationId(): string {
    return this.configService.get<string>('SQUARE_LOCATION_ID') || '';
  }

  // NEW: Get payment configuration for frontend
  async getPaymentConfig() {
    return {
      square: {
        applicationId: this.getSquareApplicationId(),
        locationId: this.getSquareLocationId(),
        enabled: this.squareService ? true : false,
      },
      paypal: {
        enabled: this.paypalService.isConfigured(),
      },
      chargeAccount: {
        enabled: true, // Always available for VIP clients
      },
    };
  }

  /**
   * Get all pending charge account payments
   */
  async getPendingChargeAccounts() {
    try {
      const pendingPayments = await this.prisma.payment.findMany({
        where: {
          paymentMethod: 'CHARGE_ACCOUNT',
          status: 'UNPAID',
        },
        include: {
          booking: {
            select: {
              confirmationId: true,
              passengerName: true,
              passengerEmail: true,
              passengerPhone: true,
              pickupAddress: true,
              dropoffAddress: true,
              pickupDateTime: true,
              bookingStatus: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      return {
        count: pendingPayments.length,
        totalAmount: pendingPayments.reduce((sum, p) => sum + p.amount, 0),
        payments: pendingPayments,
      };
    } catch (error) {
      this.logger.error('Failed to get pending charge accounts', error);
      throw new Error('Failed to fetch pending charge account payments');
    }
  }

  /**
   * Mark a charge account payment as paid
   */
  async markChargeAccountPaid(paymentId: string, adminNotes?: string) {
    try {
      const payment = await this.prisma.payment.findUnique({
        where: { id: paymentId },
        include: {
          booking: true,
        },
      });

      if (!payment) {
        throw new Error('Payment not found');
      }

      if (payment.paymentMethod !== 'CHARGE_ACCOUNT') {
        throw new Error('Payment is not a charge account payment');
      }

      if (payment.status === 'PAID') {
        throw new Error('Payment is already marked as paid');
      }

      // Update payment
      const updatedPayment = await this.prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: 'PAID',
          paidAt: new Date(),
          accountNotes: adminNotes
            ? `${payment.accountNotes || ''}\n\nAdmin: ${adminNotes}`.trim()
            : payment.accountNotes,
        },
        include: {
          booking: true,
        },
      });

      this.logger.log(`Payment ${paymentId} marked as paid`);

      // Send receipt to customer
      try {
        if (payment.booking.passengerEmail) {
          // 👈 Add null check
          await this.notificationsService.sendBookingReceipt(
            payment.booking.passengerEmail,
            {
              passengerName: payment.booking.passengerName || 'Customer',
              confirmationId: payment.booking.confirmationId,
              completedDate: new Date().toISOString(),
              pickupAddress: payment.booking.pickupAddress || '',
              dropoffAddress: payment.booking.dropoffAddress || '',
              distance: 0,
              duration: 'N/A',
              baseFare: payment.amount,
              perMileRate: 0,
              distanceCharge: 0,
              totalFare: payment.amount,
              paymentMethod: 'Account Charge',
            },
          );
        } else {
          this.logger.warn(
            `No email address for booking ${payment.booking.confirmationId}`,
          );
        }
      } catch (error) {
        this.logger.error('Failed to send receipt', error);
      }

      // After updatedPayment is saved, BEFORE return:
      this.fireAdminPaymentNotification(
        updatedPayment.booking,
        payment.amount,
        'CHARGE_ACCOUNT',
      );

      return updatedPayment;
    } catch (error) {
      this.logger.error('Failed to mark payment as paid', error);
      throw error;
    }
  }

  // NEW: Create PayPal order
  async createPaypalOrder(paymentId: string) {
    // Find payment
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (payment.status === PaymentStatus.PAID) {
      throw new BadRequestException('Payment already completed');
    }

    const websiteUrl =
      this.configService.get<string>('WEBSITE_URL') || 'http://localhost:3000';

    // Create order with PayPal
    const { orderId, approvalUrl } = await this.paypalService.createOrder(
      payment.amount,
      payment.currency,
      `${websiteUrl}/paypal/return`, // Return URL after approval
      `${websiteUrl}/pay/${paymentId}`, // Cancel URL
    );

    // Update payment record with PayPal order ID
    await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        paypalOrderId: orderId,
        paymentMethod: 'PAYPAL',
      },
    });

    this.logger.log(
      `PayPal order created for payment ${paymentId}: ${orderId}`,
    );

    return {
      orderId,
      approvalUrl,
      message: 'PayPal order created successfully',
    };
  }

  // NEW: Capture PayPal payment
  async capturePaypalPayment(dto: CapturePaypalOrderDto) {
    // Find payment by PayPal order ID
    const payment = await this.prisma.payment.findFirst({
      where: { paypalOrderId: dto.orderId },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found for this PayPal order');
    }

    if (payment.status === PaymentStatus.PAID) {
      throw new BadRequestException('Payment already completed');
    }

    // Capture the payment
    const captureResult = await this.paypalService.captureOrder(dto.orderId);

    // Update payment record
    const updatedPayment = await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.PAID,
        paypalCaptureId: captureResult.captureId,
        paypalPayerId: captureResult.payerId,
        paypalVaultToken: captureResult.vaultToken,
        paymentMethod: 'PAYPAL',
        paidAt: new Date(),
      },
      include: {
        booking: true,
      },
    });

    // Update booking status
    await this.prisma.booking.update({
      where: { id: payment.bookingId },
      data: { bookingStatus: 'CONFIRMED' },
    });

    // Send confirmation notification
    // TODO: Uncomment when notification service has sendPaymentConfirmation
    // method;

    try {
      await this.notificationsService.sendPaymentConfirmation(
        updatedPayment.booking.passengerEmail,
        updatedPayment.booking.passengerPhone,
        {
          confirmationId: updatedPayment.booking.confirmationId,
          amount: updatedPayment.amount,
          paymentMethod: 'PayPal',
        },
      );
    } catch (error) {
      this.logger.error(
        `Failed to send payment confirmation: ${error.message}`,
      );
      // Don't fail the payment if notification fails
    }
    this.fireAdminPaymentNotification(
      updatedPayment.booking,
      updatedPayment.amount,
      'PAYPAL',
    );

    this.logger.log(`PayPal payment captured for payment ${payment.id}`);

    return {
      ...updatedPayment,
      message: 'Payment processed successfully',
      successRedirectUrl:
        this.configService.get<string>('SUCCESS_REDIRECT_URL') ||
        'https://abe1.com/our-story',
    };
  }

  // NEW: Process "Charge My Account" for VIP clients
  async processChargeAccount(paymentId: string, dto: ChargeAccountDto) {
    // Find payment
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (payment.status === PaymentStatus.PAID) {
      throw new BadRequestException('Payment already completed');
    }

    // Update payment record - status remains UNPAID for manual processing
    const updatedPayment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        paymentMethod: 'CHARGE_ACCOUNT',
        accountNumber: dto.accountNumber,
        accountNotes: dto.notes,
        status: PaymentStatus.UNPAID, // Admin will mark as PAID after manual charge
      },
      include: {
        booking: true,
      },
    });

    // Update booking status to confirmed (VIP trust)
    await this.prisma.booking.update({
      where: { id: payment.bookingId },
      data: { bookingStatus: 'CONFIRMED' },
    });

    // Send confirmation to customer
    try {
      await this.notificationsService.sendPaymentConfirmation(
        updatedPayment.booking.passengerEmail,
        updatedPayment.booking.passengerPhone,
        {
          confirmationId: updatedPayment.booking.confirmationId,
          amount: updatedPayment.amount,
          paymentMethod: 'Account Charge (VIP)',
        },
      );
    } catch (error) {
      this.logger.error(`Failed to send confirmation: ${error.message}`);
    }

    // Notify admin about manual charge required
    // try {
    //   await this.notificationsService.notifyAdminChargeAccount({
    //     bookingId: updatedPayment.booking.confirmationId,
    //     accountNumber: dto.accountNumber,
    //     amount: updatedPayment.amount,
    //     customerName: updatedPayment.booking.passengerName,
    //   });
    // } catch (error) {
    //   this.logger.error(`Failed to notify admin: ${error.message}`);
    // }

    this.logger.log(`Charge account processed for payment ${payment.id}`);

    return {
      ...updatedPayment,
      message: 'Booking confirmed. Your account will be charged.',
    };
  }

  async createPayment(dto: CreatePaymentDto) {
    // Check if booking exists
    const booking = await this.prisma.booking.findUnique({
      where: { id: dto.bookingId },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    // Check if payment already exists for this booking
    const existingPayment = await this.prisma.payment.findUnique({
      where: { bookingId: dto.bookingId },
    });

    if (existingPayment) {
      throw new BadRequestException('Payment already exists for this booking');
    }

    // Build transaction note for Square dashboard
    let transactionNote = '';

    if (booking.isRoundTrip && booking.linkedBookingId) {
      // Round-trip: Show both legs
      const linkedBooking = await this.prisma.booking.findUnique({
        where: { id: booking.linkedBookingId },
      });

      if (linkedBooking) {
        const outbound =
          booking.tripLeg === 'OUTBOUND' ? booking : linkedBooking;
        const returnTrip =
          booking.tripLeg === 'RETURN' ? booking : linkedBooking;

        transactionNote =
          `ROUND-TRIP | ${booking.confirmationId}\n` +
          `TRIP 1: ${outbound.pickupAddress} → ${outbound.dropoffAddress}` +
          (outbound.tailNumber ? ` | Tail: ${outbound.tailNumber}` : '') +
          '\n' +
          `TRIP 2: ${returnTrip.pickupAddress} → ${returnTrip.dropoffAddress}` +
          (returnTrip.tailNumber ? ` | Tail: ${returnTrip.tailNumber}` : '');
      }
    } else {
      // One-way trip
      transactionNote =
        `${booking.serviceType} | ${booking.confirmationId}\n` +
        `${booking.pickupAddress} → ${booking.dropoffAddress}` +
        (booking.tailNumber ? ` | Tail: ${booking.tailNumber}` : '');
    }

    // Create payment in Square
    const squarePayment = await this.squareService.createPayment(
      dto.amount,
      'USD',
      transactionNote,
    );

    // Create payment record in database
    const payment = await this.prisma.payment.create({
      data: {
        bookingId: dto.bookingId,
        squarePaymentId: squarePayment.paymentId,
        amount: dto.amount,
        currency: 'USD',
        status: PaymentStatus.UNPAID,
      },
      include: {
        booking: true,
      },
    });

    return {
      ...payment,
      squarePaymentId: squarePayment.paymentId,
      message: 'Payment created successfully',
    };
  }

  async processCardPayment(paymentId: string, sourceId: string) {
    // Find payment
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (payment.status === PaymentStatus.PAID) {
      throw new BadRequestException('Payment already completed');
    }

    // Process payment with Square
    const squarePayment = await this.squareService.createCardPayment(
      payment.amount,
      sourceId,
      payment.currency,
    );

    // Update payment record
    const updatedPayment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        squarePaymentId: squarePayment.paymentId,
        status: PaymentStatus.PAID,
        paidAt: new Date(),
      },
      include: {
        booking: true,
      },
    });

    this.fireAdminPaymentNotification(
      updatedPayment.booking,
      payment.amount,
      'CARD',
    );

    return {
      ...updatedPayment,
      receiptUrl: squarePayment.receiptUrl,
      message: 'Payment processed successfully',
    };
  }

  // async processWebhook(body: any, signature: string) {
  //   const signatureKey = this.configService.get<string>(
  //     'SQUARE_WEBHOOK_SIGNATURE_KEY',
  //   );

  //   if (!signatureKey) {
  //     this.logger.warn('Square webhook signature key not configured');
  //     // In development, you might skip verification
  //     // In production, this should throw an error
  //   } else {
  //     const isValid = this.squareService.verifyWebhookSignature(
  //       JSON.stringify(body),
  //       signature,
  //       signatureKey,
  //     );

  //     if (!isValid) {
  //       throw new BadRequestException('Invalid webhook signature');
  //     }
  //   }

  //   const eventType = body.type;
  //   const eventData = body.data;

  //   this.logger.log(`Received Square webhook: ${eventType}`);

  //   if (eventType === 'payment.created' || eventType === 'payment.updated') {
  //     const squarePaymentId = eventData?.object?.payment?.id;
  //     const paymentStatus = eventData?.object?.payment?.status;

  //     if (squarePaymentId) {
  //       await this.updatePaymentStatus(squarePaymentId, paymentStatus);
  //     }
  //   }

  //   return { message: 'Webhook processed successfully' };
  // }
  async processWebhook(body: any, signature: string) {
    const signatureKey = this.configService.get<string>(
      'SQUARE_WEBHOOK_SIGNATURE_KEY',
    );
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');

    if (!signatureKey) {
      this.logger.warn('Square webhook signature key not configured');
      // In development, you might skip verification
      // In production, this should throw an error
    } else {
      // Skip verification in development environment only
      if (nodeEnv !== 'development') {
        const isValid = this.squareService.verifyWebhookSignature(
          JSON.stringify(body),
          signature,
          signatureKey,
        );

        if (!isValid) {
          throw new BadRequestException('Invalid webhook signature');
        }
      } else {
        this.logger.log(
          'Skipping webhook signature verification in development environment',
        );
      }
    }

    const eventType = body.type;
    const eventData = body.data;

    this.logger.log(`Received Square webhook: ${eventType}`);

    if (eventType === 'payment.created' || eventType === 'payment.updated') {
      const squarePaymentId = eventData?.object?.payment?.id;
      const paymentStatus = eventData?.object?.payment?.status;

      if (squarePaymentId) {
        await this.updatePaymentStatus(squarePaymentId, paymentStatus);
      }
    }

    return { message: 'Webhook processed successfully' };
  }

  private async updatePaymentStatus(
    squarePaymentId: string,
    squareStatus: string,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { squarePaymentId },
    });

    if (!payment) {
      this.logger.warn(
        `Payment not found for Square payment ID: ${squarePaymentId}`,
      );
      return;
    }

    let status: PaymentStatus;

    switch (squareStatus) {
      case 'COMPLETED':
        status = PaymentStatus.PAID;
        break;
      case 'FAILED':
      case 'CANCELED':
        status = PaymentStatus.FAILED;
        break;
      default:
        status = PaymentStatus.UNPAID;
    }

    // In updatePaymentStatus() — inside the PAID case:
    if (status === PaymentStatus.PAID) {
      const fullPayment = await this.prisma.payment.findUnique({
        where: { id: payment.id },
        include: { booking: true },
      });
      if (fullPayment) {
        this.fireAdminPaymentNotification(
          fullPayment.booking,
          fullPayment.amount,
          'SQUARE_WEBHOOK',
        );
      }
    }

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        status,
        paidAt: status === PaymentStatus.PAID ? new Date() : null,
      },
    });

    this.logger.log(
      `Updated payment ${payment.id} status to ${status} for Square payment ${squarePaymentId}`,
    );
  }

  private fireAdminPaymentNotification(
    booking: any,
    amount: number,
    paymentMethod: string,
  ): void {
    this.notificationsService
      .notifyAdminPaymentReceived({
        confirmationId: booking.confirmationId,
        passengerName: booking.passengerName ?? 'Unknown',
        passengerPhone: booking.passengerPhone ?? '',
        passengerEmail: booking.passengerEmail ?? null,
        amount,
        paymentMethod,
        pickupAddress: booking.pickupAddress ?? '',
        dropoffAddress: booking.dropoffAddress ?? null,
        pickupDateTime: booking.pickupDateTime,
        bookingId: booking.id,
      })
      .catch((err) =>
        this.logger.error(`Admin payment notification failed: ${err.message}`),
      );
  }

  async findByBooking(bookingId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { bookingId },
      include: {
        booking: true,
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found for this booking');
    }

    return payment;
  }

  async findOne(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        booking: true,
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    return payment;
  }

  async findAll(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        skip,
        take: limit,
        include: {
          booking: {
            select: {
              confirmationId: true,
              passengerName: true,
              type: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.payment.count(),
    ]);

    return {
      data: payments,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // PAY LATER
  async sendPaymentLink(paymentId: string, websiteUrl?: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: true,
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (payment.status === PaymentStatus.PAID) {
      throw new BadRequestException('Payment already completed');
    }

    if (!payment.booking.passengerEmail) {
      throw new BadRequestException('No email address for this booking');
    }

    // Generate payment link
    const baseUrl =
      websiteUrl ||
      this.configService.get('WEBSITE_URL') ||
      'http://localhost:5173';
    const paymentLink = `${baseUrl}/pay/${paymentId}`;

    // Send email with payment link
    await this.notificationsService.sendPaymentLinkEmail({
      email: payment.booking.passengerEmail,
      passengerName: payment.booking.passengerName,
      confirmationId: payment.booking.confirmationId,
      pickupAddress: payment.booking.pickupAddress,
      dropoffAddress: payment.booking.dropoffAddress || undefined,
      pickupDateTime: new Date(payment.booking.pickupDateTime).toLocaleString(),
      amount: payment.amount,
      paymentLink,
    });

    this.logger.log(
      `Payment link sent to ${payment.booking.passengerEmail} for payment ${paymentId}`,
    );

    return {
      message: 'Payment link sent successfully',
      email: payment.booking.passengerEmail,
      paymentLink,
    };
  }
}
