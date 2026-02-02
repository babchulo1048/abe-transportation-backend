import { Controller, Post, Get, Body, Query } from '@nestjs/common';
import { SmsService } from './sms/sms.service';
import { EmailService } from './email/email.service';
import { Public } from '../auth/guards/public.decorator';

@Controller('notifications')
export class NotificationsController {
  constructor(
    private smsService: SmsService,
    private emailService: EmailService,
  ) {}

  @Public()
  @Post('test-sms')
  async testSms(@Body() body: { phoneNumber: string; message: string }) {
    return this.smsService.sendCustomMessage(body.phoneNumber, body.message);
  }

  // @Public()
  // @Post('test-email')
  // async testEmail(
  //   @Body() body: { email: string; subject: string; message: string },
  // ) {
  //   const html = `
  //     <div style="font-family: Arial, sans-serif; padding: 20px;">
  //       <h2>Test Email</h2>
  //       <p>${body.message}</p>
  //       <p><i>This is a test email from Abe Town Car Service Backend</i></p>
  //     </div>
  //   `;
  //   return this.emailService.sendCustomEmail(body.email, body.subject, html);
  // }

  @Public()
  @Post('test-welcome-email')
  async testWelcomeEmail(@Body() body: { email: string; name: string }) {
    return this.emailService.sendWelcomeEmail(body.email, body.name);
  }

  @Public()
  @Get('test-email')
  async testEmail(@Query('to') to: string) {
    if (!to) {
      return { error: 'Please provide ?to=email@example.com' };
    }

    const result = await this.emailService.sendCustomEmail(
      to,
      'Test Email - Abe Town Car Service',
      `
      <h1>Test Email</h1>
      <p>This is a test email from Abe Town Car Service.</p>
      <p>If you received this, SMTP is working correctly!</p>
      <p>Sent at: ${new Date().toISOString()}</p>
    `,
    );

    return result;
  }
}
