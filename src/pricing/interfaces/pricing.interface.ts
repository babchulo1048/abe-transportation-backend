export enum VehicleType {
  SEDAN = 'SEDAN',
  SUV = 'SUV',
  VAN_10 = 'VAN_10',
  VAN_14 = 'VAN_14',
}

export interface RoundTripPricingBreakdown {
  outbound: PricingBreakdown;
  return: PricingBreakdown;
  combinedTotal: number;
  isRoundTrip: true;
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
  returnStops?: { address: string; stopOrder: number }[]; // separate stops for return leg

  // Round Trip
  isRoundTrip?: boolean;
  returnDate?: string;
  returnTime?: string;
  returnDistance?: number;

  // Wait time
  waitTimeMinutes?: number; // NEW

  // Pier/Cruise
  pierPickup?: string; // NEW: PIER_66, PIER_69, PIER_91
  pierDropoff?: string; // NEW: PIER_66, PIER_69, PIER_91
}

export interface PricingBreakdown {
  // Base fare calculation
  baseFare: number;
  tierApplied: string;
  distanceMiles: number;
  returnDistanceMiles?: number;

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

  // FBO-specific fields (optional - only for FBO_PREMIUM rate type)
  overageMiles?: number;
  overageCost?: number;

  // Dispatch fee fields
  dispatchFee?: number;
  distanceFromHQ?: number;
  isBeyondFreeZone?: boolean;

  // Wait time fields (NEW)
  waitTimeFee?: number;
  waitTimeMinutes?: number;
  billableWaitMinutes?: number;
  waitTimeGraceMinutes?: number;
  waitTimePerMinuteRate?: number;

  // Pier/Cruise fields (NEW)
  pierSurcharge?: number;
  isPierPickup?: boolean;
  pierLocation?: string;
}

export interface TierCalculation {
  tier: string;
  baseFare: number;
  tier2Charge: number;
  tier3Charge: number;
  tier4Charge?: number;
  tier5Charge?: number; // NEW - for 45.1-65 miles range
  mileageOverage?: number; // ← ADD (for hourly overage)
  milesOutsideRadius?: number; // ← ADD (for display)
  subtotal: number;
}
