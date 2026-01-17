import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import twilio from 'twilio';

@Injectable()
export class TwilioService {
  private readonly logger = new Logger(TwilioService.name);
  private twilioClient: twilio.Twilio;
  private readonly fromPhoneNumber: string;
  private readonly smsEnabled: boolean;

  constructor(private configService: ConfigService) {
    const accountSid = this.configService.get<string>('TWILIO_ACCOUNT_SID');
    const authToken = this.configService.get<string>('TWILIO_AUTH_TOKEN');
    this.fromPhoneNumber =
      this.configService.get<string>('TWILIO_PHONE_NUMBER') || '';
    this.smsEnabled = this.configService.get<string>('SMS_ENABLED') === 'true';

    if (!this.smsEnabled) {
      this.logger.warn('SMS is disabled in configuration');
      return;
    }

    try {
      this.twilioClient = twilio(accountSid, authToken);
      this.logger.log('Twilio client initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize Twilio client', error);
      throw error;
    }
  }

  async sendSMS(to: string, message: string): Promise<any> {
    if (!this.smsEnabled) {
      this.logger.warn(`SMS disabled - Would have sent to ${to}: ${message}`);
      return { status: 'disabled', to, message };
    }

    try {
      this.logger.log(`Sending SMS to ${to}`);
      const result = await this.twilioClient.messages.create({
        body: message,
        from: this.fromPhoneNumber,
        to: to,
      });

      this.logger.log(`SMS sent successfully to ${to}. SID: ${result.sid}`);
      return {
        sid: result.sid,
        status: result.status,
        to: result.to,
        from: result.from,
        body: result.body,
      };
    } catch (error) {
      this.logger.error(`Failed to send SMS to ${to}`, error);
      throw error;
    }
  }

  async getMessageStatus(messageSid: string): Promise<any> {
    if (!this.smsEnabled) {
      this.logger.warn('SMS is disabled');
      return null;
    }

    try {
      const message = await this.twilioClient.messages(messageSid).fetch();
      return {
        sid: message.sid,
        status: message.status,
        to: message.to,
        from: message.from,
        dateCreated: message.dateCreated,
        dateSent: message.dateSent,
        errorCode: message.errorCode,
        errorMessage: message.errorMessage,
      };
    } catch (error) {
      this.logger.error(
        `Failed to fetch message status for ${messageSid}`,
        error,
      );
      throw error;
    }
  }

  // Generate OTP (6-digit code)
  generateOTP(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }
}
