export enum VehicleType {
  SEDAN = 'SEDAN',
  SUV = 'SUV',
  VAN_10 = 'VAN_10',
  VAN_14 = 'VAN_14',
}

export interface PricingInput {
  serviceType: string;
  vehicleType: VehicleType | string;
  distance: number; // in miles
  pickupDate: string;
  pickupTime: string;
  airportCode?: string;

  // Legacy fields for backward compatibility
  pickupLocation?: string;
  dropoffLocation?: string;

  // Premium upgrades
  meetAndGreet?: boolean;
  childSeatRearFacing?: number;
  childSeatForwardFacing?: number;
  boosterSeat?: number;
  petTransport?: boolean;

  // Hourly specific
  hours?: number;

  // Multi-stop
  stops?: { address: string; stopOrder: number }[];
}

export interface PricingBreakdown {
  // Base fare calculation
  baseFare: number;
  tierApplied: string;
  distanceMiles: number;

  // Mandatory fees (keep both naming conventions for compatibility)
  serviceCharge: number;
  adminFee: number;
  bookingAdminFee: number; // Alias for adminFee

  // Surcharges
  afterHoursSurcharge: number;
  holidaySurcharge: number;

  // Add-ons
  meetAndGreetFee: number;
  childSeatFees: number;
  boosterSeatFee: number;

  // Totals
  subtotal: number;
  estimatedTotal: number;

  // Metadata
  vehicleType: string;
  serviceType: string;
  rateType: string;

  // Multi-stop
  additionalStops?: number;
  additionalStopFee?: number;
}

export interface TierCalculation {
  tier: string;
  baseFare: number;
  tier2Charge: number;
  tier3Charge: number;
  subtotal: number;
}
