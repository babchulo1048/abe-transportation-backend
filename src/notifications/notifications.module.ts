import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { SmsService } from './sms/sms.service';
import { TwilioService } from './sms/twilio.service';
import { EmailService } from './email/email.service';
import { SmtpService } from './email/smtp.service';
import { GoogleCalendarService } from './calendar/google-calendar.service';
import { CalendarModule } from './calendar/calendar.module';

@Module({
  imports: [ConfigModule, CalendarModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    SmsService,
    TwilioService,
    EmailService,
    SmtpService,
    GoogleCalendarService,
  ],
  exports: [NotificationsService, SmsService, EmailService],
})
export class NotificationsModule {}
