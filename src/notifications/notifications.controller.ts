import { Controller, Post, Body } from '@nestjs/common';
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

  @Public()
  @Post('test-email')
  async testEmail(
    @Body() body: { email: string; subject: string; message: string },
  ) {
    const html = `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h2>Test Email</h2>
        <p>${body.message}</p>
        <p><i>This is a test email from Luxury Transportation Backend</i></p>
      </div>
    `;
    return this.emailService.sendCustomEmail(body.email, body.subject, html);
  }

  @Public()
  @Post('test-welcome-email')
  async testWelcomeEmail(@Body() body: { email: string; name: string }) {
    return this.emailService.sendWelcomeEmail(body.email, body.name);
  }
}
