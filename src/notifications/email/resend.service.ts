import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class ResendService {
  private readonly logger = new Logger(ResendService.name);
  private resendClient: Resend;
  private readonly fromEmail: string;
  private readonly fromName: string;
  private readonly emailEnabled: boolean;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('RESEND_API_KEY');
    this.fromEmail = this.configService.get<string>('EMAIL_FROM') || '';
    this.fromName =
      this.configService.get<string>('EMAIL_FROM_NAME') ||
      'Abe Town Car Service';
    this.emailEnabled =
      this.configService.get<string>('EMAIL_ENABLED') === 'true';

    if (!this.emailEnabled) {
      this.logger.warn('Email is disabled in configuration');
      return;
    }

    try {
      this.resendClient = new Resend(apiKey);
      this.logger.log('Resend client initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize Resend client', error);
      throw error;
    }
  }

  async sendEmail(
    to: string,
    subject: string,
    html: string,
    text?: string,
  ): Promise<any> {
    if (!this.emailEnabled) {
      this.logger.warn(`Email disabled - Would have sent to ${to}: ${subject}`);
      return { status: 'disabled', to, subject };
    }

    try {
      this.logger.log(`Sending email to ${to}: ${subject}`);

      const result = await this.resendClient.emails.send({
        from: `${this.fromName} <${this.fromEmail}>`,
        to: [to],
        subject: subject,
        html: html,
        text: text,
      });

      this.logger.log(
        `Email sent successfully to ${to}. ID: ${result.data?.id}`,
      );
      return result;
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}`, error);
      throw error;
    }
  }

  async sendBulkEmails(
    emails: Array<{ to: string; subject: string; html: string; text?: string }>,
  ): Promise<any> {
    if (!this.emailEnabled) {
      this.logger.warn('Email is disabled');
      return { status: 'disabled' };
    }

    try {
      const emailPromises = emails.map((email) =>
        this.sendEmail(email.to, email.subject, email.html, email.text),
      );
      return await Promise.all(emailPromises);
    } catch (error) {
      this.logger.error('Failed to send bulk emails', error);
      throw error;
    }
  }
}
