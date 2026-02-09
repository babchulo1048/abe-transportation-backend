import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class BookingsScheduler {
  private readonly logger = new Logger(BookingsScheduler.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

  /**
   * Run every 5 minutes to check for Event Split pickups happening in 20 minutes
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async sendEventSplitReminders() {
    const now = new Date();
    const twentyMinutesFromNow = new Date(now.getTime() + 20 * 60 * 1000);
    const twentyFiveMinutesFromNow = new Date(now.getTime() + 25 * 60 * 1000);

    // Find Event Split bookings with returnDateTime in the 20-25 minute window
    const upcomingPickups = await this.prisma.booking.findMany({
      where: {
        serviceType: 'SPECIAL_EVENT_SPLIT',
        returnDateTime: {
          gte: twentyMinutesFromNow,
          lte: twentyFiveMinutesFromNow,
        },
        bookingStatus: {
          in: ['CONFIRMED', 'DRIVER_ASSIGNED'],
        },
      },
      include: {
        driver: {
          include: { user: true },
        },
        vehicle: true,
      },
    });

    for (const booking of upcomingPickups) {
      await this.notificationsService.sendEventSplitMeetingPointReminder(
        booking,
      );
    }

    if (upcomingPickups.length > 0) {
      this.logger.log(`Sent ${upcomingPickups.length} Event Split reminders`);
    }
  }
}
