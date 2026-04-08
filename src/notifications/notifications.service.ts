import { Injectable, Logger } from '@nestjs/common';
import { SmsService } from './sms/sms.service';
import { EmailService } from './email/email.service';
import { GoogleCalendarService } from './calendar/google-calendar.service';

@Injectable()
export class NotificationsService {
  // Helper function at the top of the class
  private formatDateTime(dateValue: any): string {
    if (!dateValue) {
      return 'Date TBD';
    }

    // If it's already a formatted string (contains comma or "at"), return as-is
    if (
      typeof dateValue === 'string' &&
      (dateValue.includes(',') || dateValue.includes(' at '))
    ) {
      return dateValue;
    }

    try {
      const date = new Date(dateValue);

      // Check if date is valid
      if (isNaN(date.getTime())) {
        // If invalid date but we have a string, return it
        if (typeof dateValue === 'string' && dateValue.length > 0) {
          return dateValue;
        }
        return 'Date TBD';
      }

      // Format: "Jan 30, 2026 at 2:30 PM"
      return date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
    } catch (error) {
      return 'Date TBD';
    }
  }

  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private smsService: SmsService,
    private emailService: EmailService,
    private readonly calendarService: GoogleCalendarService,
  ) {}

  /**
   * Send booking receipt (public wrapper)
   */
  async sendBookingReceipt(
    email: string,
    receiptData: {
      passengerName: string;
      confirmationId: string;
      completedDate: string;
      pickupAddress: string;
      dropoffAddress: string;
      distance: number;
      duration: string;
      baseFare: number;
      perMileRate: number;
      distanceCharge: number;
      totalFare: number;
      paymentMethod: string;
      secondaryEmail?: string;
    },
  ): Promise<void> {
    try {
      await this.emailService.sendBookingReceipt(email, receiptData);
      if (receiptData.secondaryEmail) {
        await this.emailService.sendBookingReceipt(
          receiptData.secondaryEmail,
          receiptData,
        );
      }
      this.logger.log(`Booking receipt sent to ${email}`);
    } catch (error) {
      this.logger.error('Failed to send booking receipt', error);
      throw error;
    }
  }

  async notifyBookingCreated(booking: any): Promise<void> {
    // pickupDateTime might already be formatted as a string from bookings.service.ts
    const pickupDateTime =
      typeof booking.pickupDateTime === 'string' &&
      booking.pickupDateTime.includes(',')
        ? booking.pickupDateTime // Already formatted
        : this.formatDateTime(booking.pickupDateTime);

    // Format returnDateTime for Event Split bookings
    const returnDateTime = booking.returnDateTime
      ? typeof booking.returnDateTime === 'string' &&
        booking.returnDateTime.includes(',')
        ? booking.returnDateTime // Already formatted
        : this.formatDateTime(booking.returnDateTime)
      : undefined;

    // Build E.164 phone: if phone already starts with '+' use as-is,
    // otherwise prepend countryCode (default +1)
    const rawPhone = booking.passengerPhone || '';
    const smsPhone = rawPhone.startsWith('+')
      ? rawPhone
      : `${booking.passengerCountryCode || '+1'}${rawPhone.replace(/\D/g, '')}`;

    // Send SMS to customer (independent - don't block email)
    if (smsPhone && smsPhone.length > 4) {
      this.smsService
        .sendBookingConfirmation(
          smsPhone,
          booking.confirmationId,
          booking.pickupAddress || 'Address TBD',
          pickupDateTime,
          booking.serviceType,
          returnDateTime,
        )
        .then(() => {
          this.logger.log(`Booking SMS sent for ${booking.confirmationId}`);
        })
        .catch((error) => {
          this.logger.error(
            `Failed to send booking SMS for ${booking.confirmationId}: ${smsPhone}`,
            error.message,
          );
        });
    } else {
      this.logger.warn(
        `Skipping SMS for ${booking.confirmationId} — no valid phone number`,
      );
    }

    // Send Email to customer (independent - don't block SMS)
    if (booking.passengerEmail) {
      this.emailService
        .sendBookingConfirmation(booking.passengerEmail, {
          passengerName: booking.passengerName || 'Valued Customer',
          confirmationId: booking.confirmationId,
          pickupAddress: booking.pickupAddress || 'Address TBD',
          dropoffAddress: booking.dropoffAddress || 'Address TBD',
          pickupDateTime: pickupDateTime,
          bookingType: booking.serviceType || booking.type || 'Transfer',
          estimatedFare: booking.estimatedTotal || booking.estimatedFare || 0,
          serviceType: booking.serviceType,
          returnDateTime: returnDateTime,
        })
        .then(() => {
          this.logger.log(
            `Booking confirmation email sent for ${booking.confirmationId}`,
          );
        })
        .catch((error) => {
          this.logger.error(
            `Failed to send booking email for ${booking.confirmationId}`,
            error.message,
          );
        });
    }

    // ✅ ADD THIS: CC for Secondary Email
    if (booking.secondaryEmail) {
      this.emailService
        .sendBookingConfirmation(booking.secondaryEmail, {
          passengerName: booking.passengerName || 'Valued Customer',
          confirmationId: booking.confirmationId,
          pickupAddress: booking.pickupAddress || 'Address TBD',
          dropoffAddress: booking.dropoffAddress || 'Address TBD',
          pickupDateTime: pickupDateTime,
          bookingType: booking.serviceType || booking.type || 'Transfer',
          estimatedFare: booking.estimatedTotal || booking.estimatedFare || 0,
          serviceType: booking.serviceType, // Ensure consistency
          returnDateTime: returnDateTime, // Ensure consistency
        })
        .then(() =>
          this.logger.log(`CC confirmation sent to ${booking.secondaryEmail}`),
        )
        .catch((err) => this.logger.error(`CC Email failed`, err.message));
    }

    // NEW: Create Google Calendar Event
    try {
      const eventId = await this.calendarService.createBookingEvent({
        id: booking.id,
        confirmationId: booking.confirmationId,
        passengerName: booking.passengerName,
        passengerPhone: booking.passengerPhone,
        passengerEmail: booking.passengerEmail,
        pickupAddress: booking.pickupAddress,
        dropoffAddress: booking.dropoffAddress,
        pickupDateTime: booking.pickupDateTime,
        serviceType: booking.serviceType,
        vehicleType: booking.vehicleType,
        passengerCount: booking.passengerCount,
        specialInstructions: booking.specialInstructions,
        // Dispatch consolidation fields
        childSeatRearFacing: booking.childSeatRearFacing,
        childSeatForwardFacing: booking.childSeatForwardFacing,
        boosterSeat: booking.boosterSeat,
        luggageCount: booking.luggageCount,
        tripDirection: booking.tripDirection,
        isRoundTrip: booking.isRoundTrip,
        meetAndGreet: booking.meetAndGreet,
        flightNumber: booking.flightNumber,
        airlineCode: booking.airlineCode,
        paymentMethod: booking.paymentMethod,
        estimatedTotal: booking.estimatedTotal,
        baseFare: booking.baseFare,
        serviceCharge: booking.serviceCharge,
        bookingAdminFee: booking.bookingAdminFee,
        additionalStopFee: booking.additionalStopFee,
        stops: booking.stops,
      });

      if (eventId) {
        this.logger.log(
          `Calendar event created for booking ${booking.confirmationId}`,
        );

        // Auto-invite customer when booking is confirmed
        if (booking.passengerEmail) {
          await this.calendarService.addCustomerAsAttendee(
            eventId,
            booking.passengerEmail,
            booking.passengerName || 'Valued Customer',
          );
        }
      }
    } catch (error) {
      this.logger.error('Failed to create calendar event:', error.message);
    }

    this.logger.log(
      `Booking notifications triggered for ${booking.confirmationId}`,
    );
  }

  async notifyDriverAssigned(
    booking: any,
    driver: any,
    vehicle: any,
  ): Promise<void> {
    const pickupDateTime = this.formatDateTime(booking.pickupDateTime);
    const chauffeurNickname =
      booking.driver?.nickname ||
      booking.driver?.user?.name ||
      'Your chauffeur';
    const chauffeurVehicle = booking.driver?.vehicle || booking.vehicle;
    const vehicleInfo = `${chauffeurVehicle?.make} ${chauffeurVehicle?.model}`;
    const vehiclePlate = chauffeurVehicle?.licensePlate || '';

    // Send SMS to customer (independent - don't block email)
    this.smsService
      .sendDriverAssignedToCustomer(
        booking.passengerPhone,
        booking.confirmationId,
        chauffeurNickname,
        vehicleInfo,
        vehiclePlate,
        booking.driver?.user?.phone || '',
      )
      .catch((error) => {
        this.logger.error('Failed to send SMS to customer', error.message);
      });

    // Send SMS to driver (independent)
    if (booking.driver?.user?.phone) {
      this.smsService
        .sendDriverAssignedToDriver(
          booking.driver.user.phone,
          booking.confirmationId,
          booking.pickupAddress,
          pickupDateTime,
          booking.passengerName,
          booking.passengerPhone,
        )
        .catch((error) => {
          this.logger.error('Failed to send SMS to driver', error.message);
        });
    }

    // Send Email to customer (independent)
    if (booking.passengerEmail) {
      this.emailService
        .sendDriverAssignment(booking.passengerEmail, {
          passengerName: booking.passengerName,
          confirmationId: booking.confirmationId,
          driverName: booking.driver?.user?.name || 'Your driver',
          driverPhone: booking.driver?.user?.phone || '',
          licenseNumber: booking.driver?.licenseNumber || '',
          vehicleMake: booking.vehicle?.make || '',
          vehicleModel: booking.vehicle?.model || '',
          vehicleColor: booking.vehicle?.color || '',
          vehiclePlate: booking.vehicle?.licensePlate || '',
          pickupAddress: booking.pickupAddress,
          pickupDateTime: pickupDateTime,
        })
        .then(() => {
          this.logger.log(
            `Driver assignment email sent for ${booking.confirmationId}`,
          );
        })
        .catch((error) => {
          this.logger.error('Failed to send email to customer', error.message);
        });
    }

    // ✅ ADD THIS: CC for Driver Assignment
    if (booking.secondaryEmail) {
      this.emailService
        .sendDriverAssignment(booking.secondaryEmail, {
          passengerName: booking.passengerName,
          confirmationId: booking.confirmationId,
          driverName: booking.driver?.user?.name || 'Your driver',
          driverPhone: booking.driver?.user?.phone || '',
          licenseNumber: booking.driver?.licenseNumber || '',
          vehicleMake: booking.vehicle?.make || '',
          vehicleModel: booking.vehicle?.model || '',
          vehicleColor: booking.vehicle?.color || '',
          vehiclePlate: booking.vehicle?.licensePlate || '',
          pickupAddress: booking.pickupAddress,
          pickupDateTime: pickupDateTime,
        })
        .catch((err) =>
          this.logger.error('CC driver assignment failed', err.message),
        );
    }

    if (booking.driver?.user?.email) {
      this.emailService
        .sendDriverAssignmentToDriver(booking.driver.user.email, {
          driverName: booking.driver?.user?.name || 'Driver',
          confirmationId: booking.confirmationId,
          passengerName: booking.passengerName,
          passengerPhone: booking.passengerPhone,
          pickupAddress: booking.pickupAddress,
          dropoffAddress: booking.dropoffAddress,
          pickupDateTime: pickupDateTime,
          vehicleMake: booking.vehicle?.make || '',
          vehicleModel: booking.vehicle?.model || '',
          vehiclePlate: booking.vehicle?.licensePlate || '',
          specialInstructions: booking.specialInstructions,
        })
        .then(() => {
          this.logger.log(
            `Driver assignment email sent to driver for ${booking.confirmationId}`,
          );
        })
        .catch((error) => {
          this.logger.error('Failed to send email to driver', error.message);
        });
    }

    // NEW: Update Google Calendar Event with driver info
    try {
      const eventId = await this.calendarService.findEventByBookingId(
        booking.id,
      );
      if (eventId) {
        await this.calendarService.updateBookingEvent(eventId, {
          confirmationId: booking.confirmationId,
          passengerName: booking.passengerName,
          passengerPhone: booking.passengerPhone,
          passengerEmail: booking.passengerEmail,
          pickupAddress: booking.pickupAddress,
          dropoffAddress: booking.dropoffAddress,
          pickupDateTime: booking.pickupDateTime,
          serviceType: booking.serviceType,
          vehicleType: booking.vehicleType,
          driverName: driver.name,
          driverPhone: driver.phone,
          vehicleInfo: `${vehicle.make} ${vehicle.model} - ${vehicle.licensePlate}`,
          bookingStatus: 'DRIVER_ASSIGNED',
          // Dispatch consolidation fields
          childSeatRearFacing: booking.childSeatRearFacing,
          childSeatForwardFacing: booking.childSeatForwardFacing,
          boosterSeat: booking.boosterSeat,
          luggageCount: booking.luggageCount,
          tripDirection: booking.tripDirection,
          isRoundTrip: booking.isRoundTrip,
          meetAndGreet: booking.meetAndGreet,
          flightNumber: booking.flightNumber,
          airlineCode: booking.airlineCode,
          paymentMethod: booking.paymentMethod,
          estimatedTotal: booking.estimatedTotal,
          baseFare: booking.baseFare,
          serviceCharge: booking.serviceCharge,
          bookingAdminFee: booking.bookingAdminFee,
          additionalStopFee: booking.additionalStopFee,
          stops: booking.stops,
        });
      }
    } catch (error) {
      this.logger.error('Failed to update calendar event:', error.message);
    }

    this.logger.log(
      `Driver assignment notifications triggered for ${booking.confirmationId}`,
    );
  }

  async notifyBookingCancelled(booking: any): Promise<void> {
    // Send SMS to customer (independent)
    this.smsService
      .sendBookingCancelled(booking.passengerPhone, booking.confirmationId)
      .then(() => {
        this.logger.log(
          `Cancellation SMS sent to customer for ${booking.confirmationId}`,
        );
      })
      .catch((error) => {
        this.logger.error(
          `Failed to send cancellation SMS to customer for ${booking.confirmationId}`,
          error.message,
        );
      });

    // Send SMS to driver if assigned (independent)
    if (booking.driver?.user?.phone) {
      this.smsService
        .sendBookingCancelled(booking.driver.user.phone, booking.confirmationId)
        .then(() => {
          this.logger.log(
            `Cancellation SMS sent to driver for ${booking.confirmationId}`,
          );
        })
        .catch((error) => {
          this.logger.error(
            `Failed to send cancellation SMS to driver for ${booking.confirmationId}`,
            error.message,
          );
        });
    }

    // TODO: Add cancellation email to customer if needed
    // if (booking.passengerEmail) {
    //   this.emailService.sendBookingCancellation(...)
    // }

    try {
      const eventId = await this.calendarService.findEventByBookingId(
        booking.id,
      );
      if (eventId) {
        await this.calendarService.deleteBookingEvent(eventId);
      }
    } catch (error) {
      this.logger.error('Failed to delete calendar event:', error.message);
    }

    this.logger.log(
      `Cancellation notifications triggered for ${booking.confirmationId}`,
    );
  }

  async sendWelcomeEmail(email: string, name: string): Promise<void> {
    try {
      await this.emailService.sendWelcomeEmail(email, name);
      this.logger.log(`Welcome email sent to ${email}`);
    } catch (error) {
      this.logger.error('Failed to send welcome email', error);
    }
  }

  async sendPaymentLinkEmail(data: {
    email: string;
    secondaryEmail?: string;
    passengerName: string;
    confirmationId: string;
    pickupAddress: string;
    dropoffAddress?: string;
    pickupDateTime: string;
    amount: number;
    paymentLink: string;
  }): Promise<void> {
    try {
      await this.emailService.sendPaymentLink(data.email, {
        passengerName: data.passengerName,
        confirmationId: data.confirmationId,
        pickupAddress: data.pickupAddress,
        dropoffAddress: data.dropoffAddress,
        pickupDateTime: data.pickupDateTime,
        amount: data.amount,
        paymentLink: data.paymentLink,
      });

      // CC: Send payment link to secondary email
      if (data.secondaryEmail) {
        await this.emailService.sendPaymentLink(data.secondaryEmail, {
          passengerName: data.passengerName,
          confirmationId: data.confirmationId,
          pickupAddress: data.pickupAddress,
          dropoffAddress: data.dropoffAddress,
          pickupDateTime: data.pickupDateTime,
          amount: data.amount,
          paymentLink: data.paymentLink,
        });
        this.logger.log(`CC payment link sent to ${data.secondaryEmail}`);
      }

      this.logger.log(
        `Payment link email sent to ${data.email} for ${data.confirmationId}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to send payment link email to ${data.email}`,
        error.message,
      );
      throw error;
    }
  }

  /**
   * Send payment confirmation for "Charge My Account" bookings
   */
  async sendPaymentConfirmation(
    email: string | null,
    phone: string | null,
    details: {
      confirmationId: string;
      amount: number;
      paymentMethod: string;
    },
  ): Promise<void> {
    try {
      // Send Email
      if (email) {
        await this.emailService.sendChargeAccountConfirmation(email, {
          confirmationId: details.confirmationId,
          amount: details.amount,
          paymentMethod: details.paymentMethod,
        });

        this.logger.log(
          `Charge account confirmation email sent to ${email} for ${details.confirmationId}`,
        );
      }

      // Send SMS
      if (phone) {
        await this.smsService.sendChargeAccountConfirmation(
          phone,
          details.confirmationId,
          details.amount,
        );

        this.logger.log(
          `Charge account confirmation SMS sent to ${phone} for ${details.confirmationId}`,
        );
      }
    } catch (error) {
      this.logger.error('Failed to send payment confirmation', error);
      throw error;
    }
  }

  /**
   * Notify admin about new "Charge My Account" payment pending
   */
  // async notifyAdminChargeAccount(details: {
  //   bookingId: string;
  //   accountNumber: string;
  //   amount: number;
  //   customerName: string;
  //   customerEmail?: string;
  //   notes?: string;
  // }): Promise<void> {
  //   try {
  //     // Get admin emails from environment or use default
  //     const adminEmails = process.env.ADMIN_NOTIFICATION_EMAILS?.split(',') || [
  //       'admin@abetowncar.com',
  //     ];

  //     // Send email to all admins
  //     for (const adminEmail of adminEmails) {
  //       await this.emailService.sendAdminChargeAccountNotification(
  //         adminEmail.trim(),
  //         {
  //           bookingId: details.bookingId,
  //           accountNumber: details.accountNumber,
  //           amount: details.amount,
  //           customerName: details.customerName,
  //           customerEmail: details.customerEmail,
  //           notes: details.notes,
  //         },
  //       );
  //     }

  //     this.logger.log(
  //       `Admin notification sent for charge account booking ${details.bookingId}`,
  //     );
  //   } catch (error) {
  //     this.logger.error('Failed to notify admin about charge account', error);
  //     // Don't throw - admin notification failure shouldn't block customer flow
  //   }
  // }

  /**
   * Send Event Split meeting point reminder (20 min before pickup)
   * This should be triggered by a cron job or scheduled task
   */
  async sendEventSplitMeetingPointReminder(booking: any): Promise<void> {
    if (booking.serviceType !== 'SPECIAL_EVENT_SPLIT') {
      return;
    }

    const meetingPoint = booking.meetingPointAddress || 'TBD';
    const driverName = booking.driver?.user?.name || 'Your driver';
    const vehicleInfo = booking.vehicle
      ? `${booking.vehicle.color} ${booking.vehicle.make} ${booking.vehicle.model} (${booking.vehicle.licensePlate})`
      : 'your assigned vehicle';
    const driverPhone = booking.driver?.user?.phone || '(206) 861-4466';

    const message = `A.B.E. Trip ${booking.confirmationId}: Your pickup is in 20 minutes. Meeting Point: ${meetingPoint}. Driver ${driverName} will be in ${vehicleInfo}. Call ${driverPhone} if needed.`;

    try {
      await this.smsService.sendCustomMessage(booking.passengerPhone, message);
      this.logger.log(
        `Event Split reminder sent for ${booking.confirmationId}`,
      );
    } catch (error) {
      this.logger.error(`Failed to send Event Split reminder`, error);
    }
  }

  /**
   * Notify assigned driver via SMS + admin via email when a flight lands
   */
  async notifyFlightLanded(booking: any, status: any): Promise<void> {
    const arrivalTime = status.estimatedArrival
      ? new Date(status.estimatedArrival).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      : 'NOW';

    const driverPhone = booking.driver?.user?.phone;
    const driverName = booking.driver?.user?.name;

    // SMS → assigned driver
    if (driverPhone) {
      const msg =
        `✈️ FLIGHT LANDED — Booking ${booking.confirmationId}: ` +
        `Flight ${booking.flightNumber} landed at ${arrivalTime}. ` +
        `Passenger: ${booking.passengerName}. ` +
        `Pickup: ${booking.pickupAddress}. Head to arrivals NOW.`;
      await this.smsService
        .sendCustomMessage(driverPhone, msg)
        .catch((err) =>
          this.logger.error(
            `Failed to send landed SMS to driver: ${err.message}`,
          ),
        );
      this.logger.log(
        `Flight landed SMS sent to driver ${driverName} for ${booking.confirmationId}`,
      );
    } else {
      this.logger.warn(
        `No driver assigned for ${booking.confirmationId} — skipping driver SMS`,
      );
    }

    // Email → admin
    // await this.emailService
    //   .sendFlightLandedAlert({
    //     confirmationId: booking.confirmationId,
    //     flightNumber: booking.flightNumber,
    //     passengerName: booking.passengerName,
    //     pickupAddress: booking.pickupAddress,
    //     arrivalTime,
    //     driverName,
    //   })
    //   .catch((err) =>
    //     this.logger.error(
    //       `Failed to send admin flight landed email: ${err.message}`,
    //     ),
    //   );
  }

  /**
   * Admin alert when Phase 1 background check can't verify flight (advance booking)
   */
  // async notifyManualFlightEntry(booking: any): Promise<void> {
  //   const pickupDateTime = this.formatDateTime(booking.pickupDateTime);
  //   await this.emailService
  //     .sendManualFlightAlert({
  //       confirmationId: booking.confirmationId,
  //       flightNumber: booking.flightNumber || 'N/A',
  //       passengerName: booking.passengerName || 'Valued Customer',
  //       passengerPhone: booking.passengerPhone || 'N/A',
  //       pickupDateTime,
  //       pickupAddress: booking.pickupAddress || 'TBD',
  //       isDayOf: false,
  //     })
  //     .catch((err) =>
  //       this.logger.warn(`Manual flight email failed: ${err.message}`),
  //     );
  // }

  /**
   * Day-of alert when Phase 2 live check still can't find the flight
   * Notifies admin only via email
   */
  // async notifyManualFlightDayOf(booking: any): Promise<void> {
  //   const pickupDateTime = this.formatDateTime(booking.pickupDateTime);

  //   await this.emailService
  //     .sendManualFlightAlert({
  //       confirmationId: booking.confirmationId,
  //       flightNumber: booking.flightNumber || 'N/A',
  //       passengerName: booking.passengerName || 'Valued Customer',
  //       passengerPhone: booking.passengerPhone || 'N/A',
  //       pickupDateTime,
  //       pickupAddress: booking.pickupAddress || 'TBD',
  //       isDayOf: true,
  //     })
  //     .catch((err) =>
  //       this.logger.warn(`Day-of manual flight email failed: ${err.message}`),
  //     );
  // }

  async sendEventSplitConfirmation(booking: any) {
    // Send email confirmation for Event Split booking
    try {
      await this.emailService.sendBookingConfirmation(booking.passengerEmail, {
        // ✅ FIXED
        passengerName: booking.passengerName || 'Valued Customer',
        confirmationId: booking.confirmationId,
        pickupAddress: booking.pickupLocation || 'Address TBD',
        dropoffAddress: booking.dropoffLocation || 'Address TBD',
        pickupDateTime: booking.scheduledTime,
        bookingType: 'Event Split Service',
        estimatedFare: booking.totalPrice || 0,
        serviceType: 'SPECIAL_EVENT_SPLIT',
        returnDateTime: booking.returnDateTime,
      });

      this.logger.log(
        `Event Split confirmation sent for booking ${booking.id}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to send Event Split confirmation: ${error.message}`,
      );
    }
  }
}
