import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';

@Injectable()
export class SmtpService {
  private readonly logger = new Logger(SmtpService.name);
  private transporter: Transporter;
  private readonly fromEmail: string;
  private readonly fromName: string;
  private readonly emailEnabled: boolean;

  constructor(private configService: ConfigService) {
    this.fromEmail =
      this.configService.get<string>('EMAIL_FROM') || 'noreply@example.com';
    this.fromName =
      this.configService.get<string>('EMAIL_FROM_NAME') ||
      'Abe Town Car Service';
    this.emailEnabled =
      this.configService.get<string>('EMAIL_ENABLED') === 'true';

    if (!this.emailEnabled) {
      this.logger.warn('Email is disabled in configuration');
      return;
    }

    this.initializeTransporter();
  }

  private initializeTransporter(): void {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = parseInt(
      this.configService.get<string>('SMTP_PORT') || '587',
      10,
    );
    const secure = this.configService.get<string>('SMTP_SECURE') === 'true';
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');

    if (!host || !user || !pass) {
      this.logger.error(
        'SMTP configuration incomplete. Required: SMTP_HOST, SMTP_USER, SMTP_PASS',
      );
      return;
    }

    try {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure, // true for 465, false for other ports
        auth: {
          user,
          pass,
        },
        // Connection timeout settings
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 10000,
      });

      // Verify connection on startup
      this.transporter.verify((error) => {
        if (error) {
          this.logger.error(
            'SMTP connection verification failed:',
            error.message,
          );
        } else {
          this.logger.log(`SMTP connected successfully to ${host}:${port}`);
        }
      });
    } catch (error) {
      this.logger.error('Failed to initialize SMTP transporter:', error);
    }
  }

  /**
   * Send a single email
   */
  async sendEmail(
    to: string,
    subject: string,
    html: string,
    text?: string,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (!this.emailEnabled) {
      this.logger.warn(`Email disabled - Would have sent to ${to}: ${subject}`);
      return { success: true, messageId: 'disabled' };
    }

    if (!this.transporter) {
      this.logger.error('SMTP transporter not initialized');
      return { success: false, error: 'SMTP transporter not initialized' };
    }

    try {
      this.logger.log(`Sending email to ${to}: ${subject}`);

      const result = await this.transporter.sendMail({
        from: `"${this.fromName}" <${this.fromEmail}>`,
        to,
        subject,
        html,
        text: text || this.stripHtml(html),
      });

      this.logger.log(
        `Email sent successfully to ${to}. MessageId: ${result.messageId}`,
      );
      return { success: true, messageId: result.messageId };
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}:`, error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send email to multiple recipients
   */
  async sendBulkEmails(
    emails: Array<{ to: string; subject: string; html: string; text?: string }>,
  ): Promise<
    Array<{ to: string; success: boolean; messageId?: string; error?: string }>
  > {
    if (!this.emailEnabled) {
      this.logger.warn('Email is disabled');
      return emails.map((e) => ({
        to: e.to,
        success: true,
        messageId: 'disabled',
      }));
    }

    const results = await Promise.allSettled(
      emails.map((email) =>
        this.sendEmail(email.to, email.subject, email.html, email.text),
      ),
    );

    return results.map((result, index) => ({
      to: emails[index].to,
      ...(result.status === 'fulfilled'
        ? result.value
        : { success: false, error: result.reason }),
    }));
  }

  /**
   * Send email with CC and BCC support
   */
  async sendEmailAdvanced(options: {
    to: string | string[];
    cc?: string | string[];
    bcc?: string | string[];
    subject: string;
    html: string;
    text?: string;
    replyTo?: string;
    attachments?: Array<{
      filename: string;
      content?: string | Buffer;
      path?: string;
    }>;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (!this.emailEnabled) {
      this.logger.warn(`Email disabled - Would have sent: ${options.subject}`);
      return { success: true, messageId: 'disabled' };
    }

    if (!this.transporter) {
      return { success: false, error: 'SMTP transporter not initialized' };
    }

    try {
      const result = await this.transporter.sendMail({
        from: `"${this.fromName}" <${this.fromEmail}>`,
        to: Array.isArray(options.to) ? options.to.join(', ') : options.to,
        cc: options.cc
          ? Array.isArray(options.cc)
            ? options.cc.join(', ')
            : options.cc
          : undefined,
        bcc: options.bcc
          ? Array.isArray(options.bcc)
            ? options.bcc.join(', ')
            : options.bcc
          : undefined,
        replyTo: options.replyTo,
        subject: options.subject,
        html: options.html,
        text: options.text || this.stripHtml(options.html),
        attachments: options.attachments,
      });

      this.logger.log(
        `Email sent successfully. MessageId: ${result.messageId}`,
      );
      return { success: true, messageId: result.messageId };
    } catch (error) {
      this.logger.error('Failed to send email:', error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Test SMTP connection
   */
  async testConnection(): Promise<{ success: boolean; message: string }> {
    if (!this.transporter) {
      return { success: false, message: 'SMTP transporter not initialized' };
    }

    try {
      await this.transporter.verify();
      return { success: true, message: 'SMTP connection successful' };
    } catch (error) {
      return {
        success: false,
        message: `SMTP connection failed: ${error.message}`,
      };
    }
  }

  /**
   * Strip HTML tags for plain text fallback
   */
  private stripHtml(html: string): string {
    return html
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
