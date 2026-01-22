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

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private prisma: PrismaService,
    private squareService: SquareService,
    private configService: ConfigService,
    private notificationsService: NotificationsService,
  ) {}

  getSquareApplicationId(): string {
    return this.configService.get<string>('SQUARE_APPLICATION_ID') || '';
  }

  getSquareLocationId(): string {
    return this.configService.get<string>('SQUARE_LOCATION_ID') || '';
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

    // Create payment in Square
    const squarePayment = await this.squareService.createPayment(
      dto.amount,
      'USD',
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
