import { Module, forwardRef } from '@nestjs/common';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { DatabaseModule } from '../database/database.module';
import { PricingModule } from '../pricing/pricing.module';
import { PaymentsModule } from '../payments/payments.module';
import { BookingsScheduler } from './bookings.scheduler';
import { ScheduleModule } from '@nestjs/schedule';
import { FlightTrackingModule } from '../flight-tracking/flight-tracking.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    NotificationsModule,
    DatabaseModule,
    PricingModule,
    FlightTrackingModule,
    forwardRef(() => PaymentsModule),
  ],
  controllers: [BookingsController],
  providers: [BookingsService, BookingsScheduler],
  exports: [BookingsService],
})
export class BookingsModule {}
