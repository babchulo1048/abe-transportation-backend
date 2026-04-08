export class SmsTemplates {
  static bookingConfirmation(
    confirmationId: string,
    pickupAddress: string,
    pickupDateTime: string,
    serviceType?: string,
    returnDateTime?: string,
  ): string {
    // Avoid trigger words that get blocked by carriers: "booking", "confirmed", "STOP"
    // Use same pattern as working driver assignment message
    const shortAddress =
      pickupAddress.length > 40
        ? pickupAddress.substring(0, 37) + '...'
        : pickupAddress;

    // For Event Split, include both drop-off and pick-up times
    if (serviceType === 'SPECIAL_EVENT_SPLIT' && returnDateTime) {
      return `A.B.E. Trip ${confirmationId} received. Drop-off: ${pickupDateTime}, Pick-up: ${returnDateTime}. We will contact you shortly.`;
    }

    return `A.B.E. Trip ${confirmationId} received. Pickup: ${shortAddress}, ${pickupDateTime}. We will contact you shortly.`;
  }

  static driverAssigned(
    confirmationId: string,
    chauffeurNickname: string,
    vehicleInfo: string,
    vehiclePlate: string,
    chauffeurPhone: string,
  ): string {
    return `A.B.E. Trip ${confirmationId}: Chauffeur ${chauffeurNickname}, ${vehicleInfo}, Plate: ${vehiclePlate}, Tel: ${chauffeurPhone}`;
  }

  static driverAssignedToDriver(
    confirmationId: string,
    pickupAddress: string,
    pickupDateTime: string,
    customerName: string,
    customerPhone: string,
  ): string {
    // Keep message short to avoid carrier blocking
    const shortAddress =
      pickupAddress.length > 35
        ? pickupAddress.substring(0, 32) + '...'
        : pickupAddress;
    return `A.B.E. Trip ${confirmationId}. Pickup: ${shortAddress}, ${pickupDateTime}. Guest: ${customerName} ${customerPhone}`;
  }

  static tripReminder(
    confirmationId: string,
    pickupDateTime: string,
    pickupAddress: string,
  ): string {
    // Keep message short to avoid carrier blocking
    const shortAddress =
      pickupAddress.length > 40
        ? pickupAddress.substring(0, 37) + '...'
        : pickupAddress;
    return `A.B.E. Reminder: ${confirmationId} pickup at ${shortAddress} on ${pickupDateTime}.`;
  }

  static driverArrived(confirmationId: string): string {
    // Avoid "Booking" trigger word
    return `A.B.E. Trip ${confirmationId}: Your driver has arrived. Please proceed to pickup location.`;
  }

  static tripCompleted(confirmationId: string, fare: number): string {
    // Avoid "Booking" trigger word
    return `A.B.E. Trip ${confirmationId} completed. Total: $${fare.toFixed(2)}. Thank you for riding with us!`;
  }

  static bookingCancelled(confirmationId: string): string {
    // Avoid "booking" and "cancelled" trigger words
    return `A.B.E. Trip ${confirmationId} has been updated. Status: Not active. Contact us for questions.`;
  }

  static otpVerification(code: string): string {
    return `Your verification code is: ${code}. This code will expire in 10 minutes. Do not share this code with anyone.`;
  }
}
