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
   * Helper to format dates for Google API without the 'Z' suffix,
   * allowing the timeZone property to correctly take precedence.
   */
  private formatToLocalISO(date: Date): string {
    return date.toISOString().replace(/Z$/, '');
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
    // Dispatch consolidation fields
    luggageCount?: number;
    tripDirection?: string;
    isRoundTrip?: boolean;
    meetAndGreet?: boolean;
    childSeatRearFacing?: number;
    childSeatForwardFacing?: number;
    boosterSeat?: number;
    flightNumber?: string;
    airlineCode?: string;
    paymentMethod?: string;
    stops?: { address: string; stopOrder: number }[];
    estimatedTotal?: number;
    baseFare?: number;
    serviceCharge?: number;
    bookingAdminFee?: number;
    additionalStopFee?: number;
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

        // Force Pacific Time offset to ensure string is interpreted correctly
          pickupTime = new Date(`${cleanedDateStr} GMT-0700`);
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
            dateTime: this.formatToLocalISO(pickupTime),
            timeZone: 'America/Los_Angeles',
          },
          end: {
            dateTime: this.formatToLocalISO(endTime),
            timeZone: 'America/Los_Angeles',
          },
          colorId: this.getColorIdForStatus('PENDING_REVIEW'),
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
      // Dispatch consolidation fields
        luggageCount?: number;
        tripDirection?: string;
        isRoundTrip?: boolean;
        meetAndGreet?: boolean;
        childSeatRearFacing?: number;
        childSeatForwardFacing?: number;
        boosterSeat?: number;
        flightNumber?: string;
        airlineCode?: string;
        paymentMethod?: string;
        stops?: { address: string; stopOrder: number }[];
        estimatedTotal?: number;
        baseFare?: number;
        serviceCharge?: number;
        bookingAdminFee?: number;
        additionalStopFee?: number;
      },
      ): Promise<boolean> {
      if (!this.isEnabled || !eventId) {
        return false;
      }

      try {
      // 1. Construct the local ISO strings manually from the payload
    // Result: "2026-04-11T00:45:00" (No 'Z' at the end)
        const pickupTimeString = `${booking.pickupDate}T${booking.pickupTime}:00`;

    // We create a date object only to calculate the end time (2 hours later)
        const dateObj = new Date(pickupTimeString);
        const endObj = new Date(dateObj.getTime() + 2 * 60 * 60 * 1000);

    // Manual format for end time to ensure no 'Z'
    // This extracts YYYY-MM-DDTHH:mm:ss
        const endTimeString = endObj.toISOString().split('.')[0].replace('Z', '');


        const colorId = booking.bookingStatus
        ? this.getColorIdForStatus(booking.bookingStatus)
        : '7';

      // Use PATCH — only sends changed fields, more efficient than PUT (events.update)
        await this.calendar.events.patch({
          calendarId: this.calendarId,
          eventId,
          requestBody: {
            summary: `🚗 ${booking.confirmationId} - ${booking.passengerName}`,
            description: this.buildEventDescription(booking),
            location: booking.pickupAddress,
            colorId,
            start: {
            // Use the variable string directly as requested
              dateTime: pickupTimeString, 
              timeZone: 'America/Los_Angeles',
            },
            end: {
           // Use the variable string directly as requested
              dateTime: endTimeString,
              timeZone: 'America/Los_Angeles',
            },
          },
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

    async addCustomerAsAttendee(
      eventId: string,
      passengerEmail: string,
      passengerName: string,
      ): Promise<boolean> {
      if (!this.isEnabled || !eventId || !passengerEmail) return false;

      try {
        await this.calendar.events.patch({
          calendarId: this.calendarId,
          eventId,
        sendUpdates: 'all', // fires the Google Calendar invite email
        requestBody: {
          attendees: [{ email: passengerEmail, displayName: passengerName }],
        },
      });
        this.logger.log(
      `Customer ${passengerEmail} added as attendee to event ${eventId}`,
      );
        return true;
      } catch (error) {
        this.logger.error(
      `Failed to add attendee to event ${eventId}: ${error.message}`,
      );
        return false;
      }
    }

  /**
   * Build event description with all booking details
   * Format matches Abraham's dispatch consolidation requirements
   */
    private buildEventDescription(booking: {
      confirmationId: string;
      passengerName: string;
      passengerPhone: string;
      passengerEmail?: string;
      pickupAddress: string;
      dropoffAddress?: string;
      pickupDateTime?: any;
      serviceType: string;
      vehicleType?: string;
      passengerCount?: number;
      specialInstructions?: string;
      driverName?: string;
      driverPhone?: string;
      vehicleInfo?: string;
      bookingStatus?: string;
      luggageCount?: number;
      tripDirection?: string;
      isRoundTrip?: boolean;
      meetAndGreet?: boolean;
      childSeatRearFacing?: number;
      childSeatForwardFacing?: number;
      boosterSeat?: number;
      flightNumber?: string;
      airlineCode?: string;
      paymentMethod?: string;
      stops?: { address: string; stopOrder: number }[];
      estimatedTotal?: number;
      baseFare?: number;
      serviceCharge?: number;
      bookingAdminFee?: number;
      additionalStopFee?: number;
    }): string {
      const rideType = booking.tripDirection
      ? `${booking.serviceType.replace(/_/g, ' ')} (${booking.tripDirection.toUpperCase()})`
      : booking.serviceType.replace(/_/g, ' ');

      const lines: (string | null)[] = [
        `- FULL NAME: ${booking.passengerName.toUpperCase()}`,
        `- PHONE NUMBER: ${booking.passengerPhone}`,
        booking.passengerEmail
        ? `- CUSTOMER EMAIL: ${booking.passengerEmail}`
        : null,
        ``,
        booking.pickupDateTime
        ? `- PICKUP DATE: ${booking.pickupDateTime}`
        : null,
        `- PICKUP ADDRESS: ${booking.pickupAddress.toUpperCase()}`,
        booking.dropoffAddress
        ? `- DROPOFF ADDRESS: ${booking.dropoffAddress.toUpperCase()}`
        : null,
        ``,
        booking.passengerCount
        ? `- NUMBER OF PASSENGERS: ${booking.passengerCount}`
        : null,
        booking.luggageCount !== undefined && booking.luggageCount !== null
        ? `- NUMBER OF LUGGAGES: ${booking.luggageCount}`
        : null,
        `- RIDE TYPE: ${rideType.toUpperCase()}`,
        booking.vehicleType
        ? `- CAR TYPE: ${booking.vehicleType.toUpperCase()}`
        : null,
        `- ROUND TRIP: ${booking.isRoundTrip ? 'YES' : 'NO'}`,
        `- MEET AND GREET: ${booking.meetAndGreet ? 'YES' : 'NO'}`,
      ];

    // Car seats section
      const hasCarSeats =
      (booking.childSeatRearFacing && booking.childSeatRearFacing > 0) ||
      (booking.childSeatForwardFacing && booking.childSeatForwardFacing > 0) ||
      (booking.boosterSeat && booking.boosterSeat > 0);

      lines.push(`- CARSEAT:`);
      if (hasCarSeats) {
        if (booking.childSeatRearFacing && booking.childSeatRearFacing > 0) {
          lines.push(`  ✅ Rear-Facing (x${booking.childSeatRearFacing}) 🪑`);
        }
        if (
          booking.childSeatForwardFacing &&
          booking.childSeatForwardFacing > 0
          ) {
          lines.push(
        `  ✅ Forward-Facing (x${booking.childSeatForwardFacing}) 🪑`,
        );
      }
      if (booking.boosterSeat && booking.boosterSeat > 0) {
        lines.push(`  ✅ Booster Seat (x${booking.boosterSeat}) 🪑`);
      }
      const totalSeats =
      (booking.childSeatRearFacing || 0) +
      (booking.childSeatForwardFacing || 0) +
      (booking.boosterSeat || 0);
      lines.push(
    `  🛡️ ${totalSeats} Car Seat${totalSeats > 1 ? 's' : ''} Total`,
    );
    } else {
      lines.push(`  NONE`);
    }

    // Additional stops
    if (booking.stops && booking.stops.length > 0) {
      lines.push(``);
      lines.push(`- ADDITIONAL STOPS:`);
      [...booking.stops]
      .sort((a, b) => a.stopOrder - b.stopOrder)
      .forEach((stop, i) => {
        lines.push(`  ${i + 1}. ${stop.address.toUpperCase()}`);
      });
    }

    // Flight info
    if (booking.flightNumber) {
      lines.push(``);
      lines.push(`- FLIGHT NUMBER: ${booking.flightNumber}`);
      if (booking.airlineCode) {
        lines.push(`- AIRLINE: ${booking.airlineCode.toUpperCase()}`);
      }
    }

    // Payment
    if (booking.paymentMethod) {
      lines.push(`- Payment Type: ${booking.paymentMethod.toUpperCase()}`);
    }

    // Customer message
    if (booking.specialInstructions) {
      lines.push(``);
      lines.push(`- MESSAGE: ${booking.specialInstructions.toUpperCase()}`);
    }

    // Cost breakdown
    if (booking.estimatedTotal) {
      lines.push(``);
      lines.push(`* Summary of Approximate Cost`);
      if (booking.baseFare)
        lines.push(`  - Base Fare: $${Number(booking.baseFare).toFixed(2)}`);
      if (booking.serviceCharge)
        lines.push(
      `  - Service charge (GRATUITY): $${Number(booking.serviceCharge).toFixed(2)}`,
      );
      if (booking.bookingAdminFee)
        lines.push(
      `  - Booking Fee: $${Number(booking.bookingAdminFee).toFixed(2)}`,
      );
      if (booking.additionalStopFee && Number(booking.additionalStopFee) > 0) {
        lines.push(
      `  - Additional Stop Fee: $${Number(booking.additionalStopFee).toFixed(2)}`,
      );
      }
      lines.push(`  - Total: $${Number(booking.estimatedTotal).toFixed(2)}`);
    }

    // Driver info (when assigned)
    if (booking.driverName) {
      lines.push(``);
      lines.push(`🚘 DRIVER ASSIGNED`);
      lines.push(`  Driver: ${booking.driverName}`);
      if (booking.driverPhone)
        lines.push(`  Driver Phone: ${booking.driverPhone}`);
      if (booking.vehicleInfo) lines.push(`  Vehicle: ${booking.vehicleInfo}`);
    }

    // Status
    if (booking.bookingStatus) {
      lines.push(``);
      lines.push(`Status: ${booking.bookingStatus.replace(/_/g, ' ')}`);
    }

    // Branding footer
    lines.push(``);
    lines.push(`━━━━━━━━━━━━━━━━━━━━━━`);
    lines.push(`A.B.E. — Absolute | Best | Executives`);
    lines.push(`Office: (206) 861-4466 | Email: info@abe1.com`);
    lines.push(
  `Established 2009 | 17 Years of Consistent Quality You Can Depend On`,
  );

    return lines.filter((line) => line !== null).join('\n');
  }

  private getColorIdForStatus(bookingStatus: string): string {
    const colorMap: Record<string, string> = {
      PENDING_REVIEW: '5', // Banana
      QUOTE_SENT: '6', // Tangerine
      QUOTE_APPROVED: '7', // Peacock
      CONFIRMED: '7', // Peacock
      DRIVER_ASSIGNED: '9', // Blueberry
      IN_PROGRESS: '10', // Basil
      COMPLETED: '2', // Sage
      CANCELLED: '11', // Tomato
      REJECTED: '11', // Tomato
      PENDING_ADMIN_APPROVAL: '6', // Tangerine (awaiting review)
      PAYMENT_RECEIVED: '7', // Peacock
    };
    return colorMap[bookingStatus] ?? '7'; // default: Peacock
  }
}