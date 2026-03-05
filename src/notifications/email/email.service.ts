import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SmtpService } from './smtp.service';
import { EmailTemplates } from '../templates/email.templates';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly adminCcEmails: string[];

  constructor(
    private smtpService: SmtpService,
    private configService: ConfigService,
  ) {
    const adminEmails = this.configService.get<string>('ADMIN_NOTIFICATION_EMAILS', '');
    this.adminCcEmails = adminEmails
      ? adminEmails.split(',').map((e) => e.trim()).filter(Boolean)
      : [];
  }

  async sendWelcomeEmail(email: string, name: string): Promise<any> {
    const html = EmailTemplates.welcomeEmail({ name, email });
    return this.smtpService.sendEmail(
      email,
      'Welcome to Abe Town Car Service!',
      html,
    );
  }

  async sendBookingConfirmation(
    email: string,
    bookingData: {
      passengerName: string;
      confirmationId: string;
      pickupAddress: string;
      dropoffAddress: string;
      pickupDateTime: string;
      bookingType: string;
      estimatedFare: number;
      serviceType?: string;
      returnDateTime?: string;
    },
  ): Promise<any> {
    const html = EmailTemplates.bookingConfirmation(bookingData);
    const subject = `Booking Confirmed - ${bookingData.confirmationId}`;

    // Use advanced email with CC to admin
    if (this.adminCcEmails.length > 0) {
      return this.smtpService.sendEmailAdvanced({
        to: email,
        cc: this.adminCcEmails,
        subject,
        html,
      });
    }

    return this.smtpService.sendEmail(email, subject, html);
  }

  async sendDriverAssignment(
    email: string,
    assignmentData: {
      passengerName: string;
      confirmationId: string;
      driverName: string;
      driverPhone: string;
      licenseNumber: string;
      vehicleMake: string;
      vehicleModel: string;
      vehicleColor: string;
      vehiclePlate: string;
      pickupAddress: string;
      pickupDateTime: string;
    },
  ): Promise<any> {
    const html = EmailTemplates.driverAssignment(assignmentData);
    return this.smtpService.sendEmail(
      email,
      `Driver Assigned - ${assignmentData.confirmationId}`,
      html,
    );
  }

  async sendDriverAssignmentToDriver(
    email: string,
    assignmentData: {
      driverName: string;
      confirmationId: string;
      passengerName: string;
      passengerPhone: string;
      pickupAddress: string;
      dropoffAddress: string;
      pickupDateTime: string;
      vehicleMake: string;
      vehicleModel: string;
      vehiclePlate: string;
      specialInstructions?: string;
    },
  ): Promise<any> {
    const html = EmailTemplates.driverAssignmentToDriver(assignmentData);
    return this.smtpService.sendEmail(
      email,
      `New Assignment - ${assignmentData.confirmationId}`,
      html,
    );
  }

  async sendPaymentLink(
    email: string,
    paymentData: {
      passengerName: string;
      confirmationId: string;
      pickupAddress: string;
      dropoffAddress?: string;
      pickupDateTime: string;
      amount: number;
      paymentLink: string;
    },
  ): Promise<any> {
    const html = EmailTemplates.paymentLinkEmail(paymentData);
    return this.smtpService.sendEmail(
      email,
      `Complete Your Payment - ${paymentData.confirmationId}`,
      html,
    );
  }

  async sendBookingReceipt(
    email: string,
    receiptData: {
      passengerName: string;
      confirmationId: string;
      completedDate: string;
      pickupAddress: string;
      dropoffAddress: string;
      distance: number;
      duration: string;
      baseFare: number;
      perMileRate: number;
      distanceCharge: number;
      tip?: number;
      totalFare: number;
      paymentMethod: string;
    },
  ): Promise<any> {
    const html = EmailTemplates.bookingReceipt(receiptData);
    return this.smtpService.sendEmail(
      email,
      `Receipt - ${receiptData.confirmationId}`,
      html,
    );
  }

  async sendPasswordReset(
    email: string,
    name: string,
    resetToken: string,
  ): Promise<any> {
    const resetLink = `${process.env.BETTER_AUTH_URL || 'http://localhost:3000'}/reset-password?token=${resetToken}`;
    const html = EmailTemplates.passwordReset({ name, resetLink });
    return this.smtpService.sendEmail(
      email,
      'Password Reset Request - Abe Town Car Service',
      html,
    );
  }

  async sendCustomEmail(
    email: string,
    subject: string,
    html: string,
  ): Promise<any> {
    return this.smtpService.sendEmail(email, subject, html);
  }

  /**
   * Send charge account confirmation to customer
   */
  async sendChargeAccountConfirmation(
    email: string,
    data: {
      confirmationId: string;
      amount: number;
      paymentMethod: string;
    },
  ): Promise<any> {
    const html = EmailTemplates.chargeAccountConfirmation(data);

    return this.smtpService.sendEmail(
      email,
      'Booking Confirmed - Account Will Be Charged',
      html,
    );
  }

  /**
   * Send admin notification about pending charge account payment
   */
  async sendAdminChargeAccountNotification(
    email: string,
    data: {
      bookingId: string;
      accountNumber: string;
      amount: number;
      customerName: string;
      customerEmail?: string;
      notes?: string;
    },
  ): Promise<any> {
    const html = EmailTemplates.adminChargeAccountNotification(data);

    return this.smtpService.sendEmail(
      email,
      `🔔 New Account Charge Pending - ${data.bookingId}`,
      html,
    );
  }
}
