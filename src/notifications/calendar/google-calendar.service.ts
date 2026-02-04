import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { google, calendar_v3 } from 'googleapis';

@Injectable()
export class GoogleCalendarService implements OnModuleInit {
  private readonly logger = new Logger(GoogleCalendarService.name);
  private calendar: calendar_v3.Calendar;
  private calendarId: string;
  private isEnabled: boolean;

  constructor(private configService: ConfigService) {}

  async onModuleInit() {
    this.isEnabled =
      this.configService.get('GOOGLE_CALENDAR_ENABLED') === 'true';

    if (!this.isEnabled) {
      this.logger.log('Google Calendar integration is disabled');
      return;
    }

    try {
      const auth = new google.auth.JWT({
        email: this.configService.get('GOOGLE_SERVICE_ACCOUNT_EMAIL')!,
        key: this.configService
          .get('GOOGLE_PRIVATE_KEY')
          ?.replace(/\\n/g, '\n'),
        scopes: ['https://www.googleapis.com/auth/calendar'],
      });

      this.calendar = google.calendar({ version: 'v3', auth });
      this.calendarId = this.configService.get('GOOGLE_CALENDAR_ID')!;

      // Test connection
      await this.calendar.calendarList.list();
      this.logger.log('Google Calendar connected successfully');
    } catch (error) {
      this.logger.error('Failed to initialize Google Calendar:', error.message);
      this.isEnabled = false;
    }
  }

  /**
   * Create a calendar event for a booking
   */
  async createBookingEvent(booking: {
    id: string;
    confirmationId: string;
    passengerName: string;
    passengerPhone: string;
    passengerEmail?: string;
    pickupAddress: string;
    dropoffAddress?: string;
    pickupDateTime: any;
    serviceType: string;
    vehicleType?: string;
    passengerCount?: number;
    specialInstructions?: string;
    driverName?: string;
    driverPhone?: string;
    vehicleInfo?: string;
  }): Promise<string | null> {
    if (!this.isEnabled) {
      this.logger.warn('Google Calendar is disabled, skipping event creation');
      return null;
    }

    try {
      let pickupTime: Date;

      // 1. Robust Date Translator
      if (booking.pickupDateTime instanceof Date) {
        pickupTime = booking.pickupDateTime;
      }
      // Handle the "Sunday, February 15, 2026 at 2:00 PM" format
      else if (
        typeof booking.pickupDateTime === 'string' &&
        booking.pickupDateTime.includes(' at ')
      ) {
        const cleanedDateStr = booking.pickupDateTime
          .replace(/^[A-Za-z]+, /, '') // Removes "Sunday, "
          .replace(' at ', ' '); // Changes " at " to a space
        pickupTime = new Date(cleanedDateStr);
      } else {
        pickupTime = new Date(booking.pickupDateTime);
      }

      // 2. Final Validation Check
      if (isNaN(pickupTime.getTime())) {
        this.logger.error(
          `Invalid date received for booking ${booking.confirmationId}: ${booking.pickupDateTime}`,
        );
        return null;
      }

      // 3. Default event duration: 2 hours
      const endTime = new Date(pickupTime.getTime() + 2 * 60 * 60 * 1000);

      const event: calendar_v3.Schema$Event = {
        summary: `🚗 ${booking.confirmationId} - ${booking.passengerName}`,
        description: this.buildEventDescription(booking),
        location: booking.pickupAddress,
        start: {
          dateTime: pickupTime.toISOString(),
          timeZone: 'America/Los_Angeles',
        },
        end: {
          dateTime: endTime.toISOString(),
          timeZone: 'America/Los_Angeles',
        },
        colorId: '7',
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: 60 },
            { method: 'popup', minutes: 30 },
          ],
        },
        extendedProperties: {
          private: {
            bookingId: booking.id,
            confirmationId: booking.confirmationId,
          },
        },
      };

      const response = await this.calendar.events.insert({
        calendarId: this.calendarId,
        requestBody: event,
      });

      this.logger.log(
        `Calendar event created: ${response.data.id} for booking ${booking.confirmationId}`,
      );
      return response.data.id || null;
    } catch (error) {
      this.logger.error(
        `Failed to create calendar event for ${booking.confirmationId}: ${error.message}`,
      );
      return null;
    }
  }

  /**
   * Update an existing calendar event
   */
  async updateBookingEvent(
    eventId: string,
    booking: {
      confirmationId: string;
      passengerName: string;
      passengerPhone: string;
      passengerEmail?: string;
      pickupAddress: string;
      dropoffAddress?: string;
      pickupDateTime: Date;
      serviceType: string;
      vehicleType?: string;
      driverName?: string;
      driverPhone?: string;
      vehicleInfo?: string;
      bookingStatus?: string;
    },
  ): Promise<boolean> {
    if (!this.isEnabled || !eventId) {
      return false;
    }

    try {
      const pickupTime = new Date(booking.pickupDateTime);
      const endTime = new Date(pickupTime.getTime() + 2 * 60 * 60 * 1000);

      // Determine color based on status
      let colorId = '7'; // Default: Cyan
      if (booking.bookingStatus === 'DRIVER_ASSIGNED') {
        colorId = '10'; // Green
      } else if (booking.bookingStatus === 'IN_PROGRESS') {
        colorId = '5'; // Yellow
      } else if (booking.bookingStatus === 'COMPLETED') {
        colorId = '8'; // Gray
      }

      const event: calendar_v3.Schema$Event = {
        summary: `🚗 ${booking.confirmationId} - ${booking.passengerName}`,
        description: this.buildEventDescription(booking),
        location: booking.pickupAddress,
        start: {
          dateTime: pickupTime.toISOString(),
          timeZone: 'America/Los_Angeles',
        },
        end: {
          dateTime: endTime.toISOString(),
          timeZone: 'America/Los_Angeles',
        },
        colorId,
      };

      await this.calendar.events.update({
        calendarId: this.calendarId,
        eventId,
        requestBody: event,
      });

      this.logger.log(`Calendar event updated: ${eventId}`);
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to update calendar event ${eventId}:`,
        error.message,
      );
      return false;
    }
  }

  /**
   * Delete a calendar event (for cancelled bookings)
   */
  async deleteBookingEvent(eventId: string): Promise<boolean> {
    if (!this.isEnabled || !eventId) {
      return false;
    }

    try {
      await this.calendar.events.delete({
        calendarId: this.calendarId,
        eventId,
      });

      this.logger.log(`Calendar event deleted: ${eventId}`);
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to delete calendar event ${eventId}:`,
        error.message,
      );
      return false;
    }
  }

  /**
   * Find event by booking ID
   */
  async findEventByBookingId(bookingId: string): Promise<string | null> {
    if (!this.isEnabled) {
      return null;
    }

    try {
      const response = await this.calendar.events.list({
        calendarId: this.calendarId,
        privateExtendedProperty: [`bookingId=${bookingId}`],
        maxResults: 1,
      });

      if (response.data.items && response.data.items.length > 0) {
        return response.data.items[0].id || null;
      }
      return null;
    } catch (error) {
      this.logger.error(
        `Failed to find calendar event for booking ${bookingId}:`,
        error.message,
      );
      return null;
    }
  }

  /**
   * Build event description with all booking details
   */
  private buildEventDescription(booking: {
    confirmationId: string;
    passengerName: string;
    passengerPhone: string;
    passengerEmail?: string;
    pickupAddress: string;
    dropoffAddress?: string;
    serviceType: string;
    vehicleType?: string;
    passengerCount?: number;
    specialInstructions?: string;
    driverName?: string;
    driverPhone?: string;
    vehicleInfo?: string;
    bookingStatus?: string;
  }): string {
    const lines = [
      `📋 BOOKING: ${booking.confirmationId}`,
      `━━━━━━━━━━━━━━━━━━━━━━`,
      ``,
      `👤 PASSENGER`,
      `   Name: ${booking.passengerName}`,
      `   Phone: ${booking.passengerPhone}`,
      booking.passengerEmail ? `   Email: ${booking.passengerEmail}` : null,
      booking.passengerCount
        ? `   Passengers: ${booking.passengerCount}`
        : null,
      ``,
      `📍 TRIP DETAILS`,
      `   Pickup: ${booking.pickupAddress}`,
      booking.dropoffAddress ? `   Dropoff: ${booking.dropoffAddress}` : null,
      `   Service: ${booking.serviceType.replace(/_/g, ' ')}`,
      booking.vehicleType ? `   Vehicle Type: ${booking.vehicleType}` : null,
    ];

    if (booking.driverName) {
      lines.push(
        ``,
        `🚘 DRIVER ASSIGNED`,
        `   Driver: ${booking.driverName}`,
        booking.driverPhone ? `   Driver Phone: ${booking.driverPhone}` : null,
        booking.vehicleInfo ? `   Vehicle: ${booking.vehicleInfo}` : null,
      );
    }

    if (booking.specialInstructions) {
      lines.push(
        ``,
        `📝 SPECIAL INSTRUCTIONS`,
        `   ${booking.specialInstructions}`,
      );
    }

    if (booking.bookingStatus) {
      lines.push(
        ``,
        `━━━━━━━━━━━━━━━━━━━━━━`,
        `Status: ${booking.bookingStatus.replace(/_/g, ' ')}`,
      );
    }

    lines.push(
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━`,
      `A.B.E. - Absolute Best Executives`,
      `Office: (206) 861-4466`,
    );

    return lines.filter(Boolean).join('\n');
  }
}
