import { Injectable, Logger } from '@nestjs/common';
import { ResendService } from './resend.service';
import { EmailTemplates } from '../templates/email.templates';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private resendService: ResendService) {}

  async sendWelcomeEmail(email: string, name: string): Promise<any> {
    const html = EmailTemplates.welcomeEmail({ name, email });
    return this.resendService.sendEmail(
      email,
      'Welcome to Abe Town Car Service! 🚗',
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
    },
  ): Promise<any> {
    const html = EmailTemplates.bookingConfirmation(bookingData);
    return this.resendService.sendEmail(
      email,
      `[ACTION REQUIRED] Reservation Request Received: #${bookingData.confirmationId}`,
      html,
    );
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
    return this.resendService.sendEmail(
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
    return this.resendService.sendEmail(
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
    return this.resendService.sendEmail(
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
    return this.resendService.sendEmail(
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
    return this.resendService.sendEmail(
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
    return this.resendService.sendEmail(email, subject, html);
  }
}
