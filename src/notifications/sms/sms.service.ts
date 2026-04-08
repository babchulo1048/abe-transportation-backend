import { Injectable, Logger } from '@nestjs/common';
import { TwilioService } from './twilio.service';
import { SmsTemplates } from '../templates/sms.templates';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(private twilioService: TwilioService) {}

  async sendBookingConfirmation(
    phoneNumber: string,
    confirmationId: string,
    pickupAddress: string,
    pickupDateTime: string,
    serviceType?: string,
    returnDateTime?: string,
  ): Promise<any> {
    const message = SmsTemplates.bookingConfirmation(
      confirmationId,
      pickupAddress,
      pickupDateTime,
      serviceType,
      returnDateTime,
    );
    return this.twilioService.sendSMS(phoneNumber, message);
  }

  async sendDriverAssignedToCustomer(
    phoneNumber: string,
    confirmationId: string,
    chauffeurNickname: string,
    vehicleInfo: string,
    vehiclePlate: string,
    chauffeurPhone: string,
  ): Promise<any> {
    const message = SmsTemplates.driverAssigned(
      confirmationId,
      chauffeurNickname,
      vehicleInfo,
      vehiclePlate,
      chauffeurPhone,
    );
    return this.twilioService.sendSMS(phoneNumber, message);
  }

  async sendDriverAssignedToDriver(
    phoneNumber: string,
    confirmationId: string,
    pickupAddress: string,
    pickupDateTime: string,
    customerName: string,
    customerPhone: string,
  ): Promise<any> {
    const message = SmsTemplates.driverAssignedToDriver(
      confirmationId,
      pickupAddress,
      pickupDateTime,
      customerName,
      customerPhone,
    );
    return this.twilioService.sendSMS(phoneNumber, message);
  }

  async sendTripReminder(
    phoneNumber: string,
    confirmationId: string,
    pickupDateTime: string,
    pickupAddress: string,
  ): Promise<any> {
    const message = SmsTemplates.tripReminder(
      confirmationId,
      pickupDateTime,
      pickupAddress,
    );
    return this.twilioService.sendSMS(phoneNumber, message);
  }

  async sendDriverArrived(
    phoneNumber: string,
    confirmationId: string,
  ): Promise<any> {
    const message = SmsTemplates.driverArrived(confirmationId);
    return this.twilioService.sendSMS(phoneNumber, message);
  }

  async sendTripCompleted(
    phoneNumber: string,
    confirmationId: string,
    fare: number,
  ): Promise<any> {
    const message = SmsTemplates.tripCompleted(confirmationId, fare);
    return this.twilioService.sendSMS(phoneNumber, message);
  }

  async sendBookingCancelled(
    phoneNumber: string,
    confirmationId: string,
  ): Promise<any> {
    const message = SmsTemplates.bookingCancelled(confirmationId);
    return this.twilioService.sendSMS(phoneNumber, message);
  }

  async sendOTP(phoneNumber: string): Promise<{ otp: string }> {
    const otp = this.twilioService.generateOTP();
    const message = SmsTemplates.otpVerification(otp);
    await this.twilioService.sendSMS(phoneNumber, message);
    return { otp };
  }

  async sendCustomMessage(phoneNumber: string, message: string): Promise<any> {
    return this.twilioService.sendSMS(phoneNumber, message);
  }

  /**
   * Send charge account confirmation SMS
   */
  async sendChargeAccountConfirmation(
    phoneNumber: string,
    confirmationId: string,
    amount: number,
  ): Promise<any> {
    try {
      const message = `ABE Town Car: Booking ${confirmationId} confirmed! Your account will be charged $${amount.toFixed(2)} after your trip. Thank you!`;

      return await this.twilioService.sendSMS(phoneNumber, message);
    } catch (error) {
      this.logger.error(
        `Failed to send charge account SMS to ${phoneNumber}`,
        error,
      );
      throw error;
    }
  }

  async sendOtp(phoneNumber: string, otpCode: string): Promise<any> {
    const message = `Your A.B.E. Towncar verification code is: ${otpCode}. This code expires in 5 minutes. Do not share this code.`;
    return this.twilioService.sendSMS(phoneNumber, message);
  }
}
