// import { Injectable, Logger } from '@nestjs/common';
// import { SmsService } from './sms/sms.service';

// @Injectable()
// export class NotificationsService {
//   private readonly logger = new Logger(NotificationsService.name);

//   constructor(private smsService: SmsService) {}

//   async notifyBookingCreated(booking: any): Promise<void> {
//     try {
//       // Format pickup date/time
//       const pickupDateTime = new Date(booking.pickupDateTime).toLocaleString();

//       // Send SMS to customer
//       await this.smsService.sendBookingConfirmation(
//         booking.passengerPhone,
//         booking.confirmationId,
//         booking.pickupAddress,
//         pickupDateTime,
//       );

//       this.logger.log(
//         `Booking confirmation sent for ${booking.confirmationId}`,
//       );
//     } catch (error) {
//       this.logger.error('Failed to send booking confirmation', error);
//       // Don't throw - notification failure shouldn't break booking creation
//     }
//   }

//   async notifyDriverAssigned(booking: any): Promise<void> {
//     try {
//       const pickupDateTime = new Date(booking.pickupDateTime).toLocaleString();
//       const vehicleInfo = `${booking.vehicle.make} ${booking.vehicle.model} (${booking.vehicle.licensePlate})`;

//       // Send SMS to customer
//       await this.smsService.sendDriverAssignedToCustomer(
//         booking.passengerPhone,
//         booking.confirmationId,
//         booking.driver.user.name,
//         vehicleInfo,
//         booking.driver.user.phone,
//       );

//       // Send SMS to driver
//       await this.smsService.sendDriverAssignedToDriver(
//         booking.driver.user.phone,
//         booking.confirmationId,
//         booking.pickupAddress,
//         pickupDateTime,
//         booking.passengerName,
//         booking.passengerPhone,
//       );

//       this.logger.log(
//         `Driver assignment notifications sent for ${booking.confirmationId}`,
//       );
//     } catch (error) {
//       this.logger.error(
//         'Failed to send driver assignment notifications',
//         error,
//       );
//     }
//   }

//   async notifyBookingCancelled(booking: any): Promise<void> {
//     try {
//       // Send to customer
//       await this.smsService.sendBookingCancelled(
//         booking.passengerPhone,
//         booking.confirmationId,
//       );

//       // If driver is assigned, notify driver too
//       if (booking.driver?.user?.phone) {
//         await this.smsService.sendBookingCancelled(
//           booking.driver.user.phone,
//           booking.confirmationId,
//         );
//       }

//       this.logger.log(
//         `Cancellation notifications sent for ${booking.confirmationId}`,
//       );
//     } catch (error) {
//       this.logger.error('Failed to send cancellation notifications', error);
//     }
//   }
// }

import { Injectable, Logger } from '@nestjs/common';
import { SmsService } from './sms/sms.service';
import { EmailService } from './email/email.service';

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
  ) {}

  async notifyBookingCreated(booking: any): Promise<void> {
    try {
      // pickupDateTime might already be formatted as a string from bookings.service.ts
      const pickupDateTime =
        typeof booking.pickupDateTime === 'string' &&
        booking.pickupDateTime.includes(',')
          ? booking.pickupDateTime // Already formatted
          : this.formatDateTime(booking.pickupDateTime);

      // Send SMS to customer
      await this.smsService.sendBookingConfirmation(
        booking.passengerPhone,
        booking.confirmationId,
        booking.pickupAddress || 'Address TBD',
        pickupDateTime,
      );

      // Send Email to customer
      if (booking.passengerEmail) {
        await this.emailService.sendBookingConfirmation(
          booking.passengerEmail,
          {
            passengerName: booking.passengerName || 'Valued Customer',
            confirmationId: booking.confirmationId,
            pickupAddress: booking.pickupAddress || 'Address TBD',
            dropoffAddress: booking.dropoffAddress || 'Address TBD',
            pickupDateTime: pickupDateTime,
            bookingType: booking.serviceType || booking.type || 'Transfer',
            estimatedFare: booking.estimatedTotal || booking.estimatedFare || 0,
          },
        );
      }

      this.logger.log(
        `Booking notifications sent for ${booking.confirmationId}`,
      );
    } catch (error) {
      this.logger.error('Failed to send booking notifications', error);
    }
  }

  async notifyDriverAssigned(booking: any): Promise<void> {
    const pickupDateTime = this.formatDateTime(booking.pickupDateTime);
    const vehicleInfo = `${booking.vehicle?.make} ${booking.vehicle?.model} (${booking.vehicle?.licensePlate})`;

    // Send SMS to customer (independent - don't block email)
    this.smsService
      .sendDriverAssignedToCustomer(
        booking.passengerPhone,
        booking.confirmationId,
        booking.driver?.user?.name || 'Your driver',
        vehicleInfo,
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

    this.logger.log(
      `Driver assignment notifications triggered for ${booking.confirmationId}`,
    );
  }

  async notifyBookingCancelled(booking: any): Promise<void> {
    try {
      // Send SMS to customer
      await this.smsService.sendBookingCancelled(
        booking.passengerPhone,
        booking.confirmationId,
      );

      // If driver is assigned, notify driver too
      if (booking.driver?.user?.phone) {
        await this.smsService.sendBookingCancelled(
          booking.driver.user.phone,
          booking.confirmationId,
        );
      }

      this.logger.log(
        `Cancellation notifications sent for ${booking.confirmationId}`,
      );
    } catch (error) {
      this.logger.error('Failed to send cancellation notifications', error);
    }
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
}
