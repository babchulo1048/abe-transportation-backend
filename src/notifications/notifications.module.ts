import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { SmsService } from './sms/sms.service';
import { TwilioService } from './sms/twilio.service';
import { EmailService } from './email/email.service';
import { ResendService } from './email/resend.service';

@Module({
  imports: [ConfigModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    SmsService,
    TwilioService,
    EmailService,
    ResendService,
  ],
  exports: [NotificationsService, SmsService, EmailService],
})
export class NotificationsModule {}
