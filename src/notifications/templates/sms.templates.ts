export class SmsTemplates {
  static bookingConfirmation(
    confirmationId: string,
    pickupAddress: string,
    pickupDateTime: string,
  ): string {
    return `Booking confirmed! ID: ${confirmationId}. Pickup: ${pickupAddress} at ${pickupDateTime}. Thank you for choosing Luxury Transportation.`;
  }

  static driverAssigned(
    confirmationId: string,
    driverName: string,
    vehicleInfo: string,
    driverPhone: string,
  ): string {
    return `Your driver has been assigned! Booking: ${confirmationId}. Driver: ${driverName}, Vehicle: ${vehicleInfo}, Phone: ${driverPhone}.`;
  }

  static driverAssignedToDriver(
    confirmationId: string,
    pickupAddress: string,
    pickupDateTime: string,
    customerName: string,
    customerPhone: string,
  ): string {
    return `New booking assigned! ID: ${confirmationId}. Pickup: ${pickupAddress} at ${pickupDateTime}. Customer: ${customerName}, Phone: ${customerPhone}.`;
  }

  static tripReminder(
    confirmationId: string,
    pickupDateTime: string,
    pickupAddress: string,
  ): string {
    return `Reminder: Your ride is scheduled for ${pickupDateTime}. Pickup: ${pickupAddress}. Booking ID: ${confirmationId}.`;
  }

  static driverArrived(confirmationId: string): string {
    return `Your driver has arrived! Booking ID: ${confirmationId}. Please proceed to the pickup location.`;
  }

  static tripCompleted(confirmationId: string, fare: number): string {
    return `Trip completed! Booking: ${confirmationId}. Total fare: $${fare.toFixed(2)}. Thank you for riding with us!`;
  }

  static bookingCancelled(confirmationId: string): string {
    return `Your booking ${confirmationId} has been cancelled. If you have any questions, please contact us.`;
  }

  static otpVerification(code: string): string {
    return `Your verification code is: ${code}. This code will expire in 10 minutes. Do not share this code with anyone.`;
  }
}
