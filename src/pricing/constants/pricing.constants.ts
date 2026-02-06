// ===========================================
// VEHICLE TYPES
// ===========================================
export enum VehicleType {
  SEDAN = 'SEDAN',
  SUV = 'SUV',
  VAN_10 = 'VAN_10',
  VAN_14 = 'VAN_14',
}

// ===========================================
// DISTANCE TIER THRESHOLDS
// ===========================================
export const TIER_THRESHOLDS = {
  TIER_1_MAX: 10.0, // 0 - 10.0 miles
  TIER_2_MAX: 30.0, // 10.1 - 30.0 miles
  TIER_3_MAX: 65.0, // 30.1 - 65.0 miles
  TIER_4_MIN: 65.1, // 65.1+ miles
};

// ===========================================
// BASE RATES (Tier 1: 0-10 miles)
// ===========================================
export const STANDARD_BASE_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 85.0,
  [VehicleType.SUV]: 95.0,
  [VehicleType.VAN_10]: 225.0,
  [VehicleType.VAN_14]: 250.0,
};

export const PAE_BASE_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 95.0,
  [VehicleType.SUV]: 105.0,
  [VehicleType.VAN_10]: 230.0,
  [VehicleType.VAN_14]: 255.0,
};

// ===========================================
// PER-MILE RATES
// ===========================================
export const MID_TIER_RATE = 4.0; // Tier 2: $4.00/mile over 10
export const REGIONAL_RATE = 3.85; // Tier 3: $3.85/mile over 30

// Long-Distance Rates (Tier 4: 65.1+ miles - flat rate from mile 1)
export const LONG_DISTANCE_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 4.5,
  [VehicleType.SUV]: 4.75,
  [VehicleType.VAN_10]: 5.0,
  [VehicleType.VAN_14]: 5.25,
};

// ===========================================
// MANDATORY FEES
// ===========================================
export const ADMIN_FEE = 2.0;
export const SERVICE_CHARGE_PERCENTAGE = 0.2; // 20%

// ===========================================
// SURCHARGES
// ===========================================
export const AFTER_HOURS_SURCHARGE = 12.0;
export const AFTER_HOURS_START = 0; // 12:00 AM (midnight)
export const AFTER_HOURS_END = 4; // 4:00 AM

export const HOLIDAY_SURCHARGE = 20.0;
export const HOLIDAYS = [
  '2025-01-01',
  '2025-07-04',
  '2025-11-28',
  '2025-12-25',
  '2026-01-01',
  '2026-07-04',
  '2026-11-26',
  '2026-12-25',
  '2027-01-01',
  '2027-07-04',
  '2027-11-25',
  '2027-12-25',
];

// ===========================================
// ADD-ONS
// ===========================================
export const MEET_AND_GREET_FEE = 25.0;
export const CHILD_SEAT_FEE = 20.0;
export const BOOSTER_SEAT_FEE = 10.0;
export const PET_TRANSPORT_FEE = 0.0;

// ===========================================
// HOURLY RATES (AS_DIRECTED_HOURLY)
// ===========================================
export const HOURLY_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 75.0,
  [VehicleType.SUV]: 95.0,
  [VehicleType.VAN_10]: 110.0,
  [VehicleType.VAN_14]: 125.0,
};

export const MINIMUM_HOURS = 3;
export const SEATTLE_CENTER = { lat: 47.6062, lng: -122.3321 };
export const HOURLY_MAX_RADIUS_MILES = 20;

// ===========================================
// CRUISE/LEISURE FLAT RATES
// ===========================================
export const CRUISE_FLAT_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 95.0,
  [VehicleType.SUV]: 105.0,
  [VehicleType.VAN_10]: 235.0,
  [VehicleType.VAN_14]: 260.0,
};

// ===========================================
// SPECIAL EVENTS PREMIUM
// ===========================================
export const SPECIAL_EVENTS_PREMIUM = 0.2; // 20% premium

// ===========================================
// AIRPORT CODES
// ===========================================
// Commercial airports - standard rates
export const STANDARD_AIRPORTS = ['SEA'];

// PAE (Paine Field) premium airports - slightly higher base rates
export const PAE_AIRPORTS = ['PAE', 'PAE-PRIVATE'];

// All private/FBO airports that use FBO premium rates (same as PAE premium)
// Client requirement: "apply the Premium FBO Pricing" for all private aviation
export const FBO_PREMIUM_AIRPORTS = [
  // Major Private Hubs
  'BFI',
  'SEA-PRIVATE',
  'PAE-PRIVATE',
  'RNT',
  // North Region
  'BLI',
  'AWO',
  'WN53',
  'BVS',
  '13W',
  '38W',
  // Eastside & Sammamish Corridor
  'S43',
  'W16',
  'S50',
  '8S2',
  // South Region
  'OLM',
  'TIW',
  'KPLU',
  'GRF',
  'S36',
  // West & Seaplane Terminals
  'LAKE-UNION',
  'LAKE-WASH',
  'PWT',
  'SHN',
];

// Combined: all airports that get premium rates
export const ALL_PREMIUM_AIRPORTS = [...PAE_AIRPORTS, ...FBO_PREMIUM_AIRPORTS];
// ===========================================
// MULTI-STOP PRICING
// ===========================================
export const ADDITIONAL_STOP_FEE = 25.0;
export const MAX_ADDITIONAL_STOPS = 5;
