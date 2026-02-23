// ===========================================
// VEHICLE TYPES
// ===========================================
export enum VehicleType {
  SEDAN = 'SEDAN',
  SUV = 'SUV',
  VAN_10 = 'VAN_10',
  VAN_14 = 'VAN_14',
}

/// ===========================================
// UNIVERSAL BASIC CRATE SYSTEM
// Updated: February 7, 2026
// ===========================================

// Base Rates (covers first 10.0 miles)
export const STANDARD_BASE_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 85.0,
  [VehicleType.SUV]: 105.0, // UPDATED from $95 → $105
  [VehicleType.VAN_10]: 225.0,
  [VehicleType.VAN_14]: 250.0,
};

export const PAE_BASE_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 95.0, // +$10 premium
  [VehicleType.SUV]: 105.0, // same as standard
  [VehicleType.VAN_10]: 230.0, // +$5 premium
  [VehicleType.VAN_14]: 255.0, // +$5 premium
};

// Universal Mileage Tiers (applies to ALL vehicles)
// Format: Range in miles, rate per mile
export const MILEAGE_TIERS = [
  { startMile: 11, endMile: 20, rate: 3.85 }, // Tier 2: 10 miles
  { startMile: 21, endMile: 30, rate: 4.0 }, // Tier 3: 10 miles
  { startMile: 31, endMile: 45, rate: 4.25 }, // Tier 4: 15 miles
  { startMile: 46, endMile: 65, rate: 4.5 }, // Tier 5: 20 miles
];

// Long-Distance Flat Rate (65.1+ miles)
export const LONG_DISTANCE_THRESHOLD = 65.1;
// export const LONG_DISTANCE_RATE = 5.0; // Universal $5.00/mile (from mile 1)
export const LONG_DISTANCE_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 4.5, // $4.50/mile from mile 1
  [VehicleType.SUV]: 5.0, // $5.00/mile from mile 1
  [VehicleType.VAN_10]: 7.0, // $7.00/mile from mile 1
  [VehicleType.VAN_14]: 8.0, // $8.00/mile from mile 1
};
// ===========================================
// MANDATORY FEES
// ===========================================
export const ADMIN_FEE = 3.0;
export const SERVICE_CHARGE_PERCENTAGE = 0.2; // 20%

// ===========================================
// SURCHARGES
// ===========================================
// Late Night Surcharge: 12:00 AM - 4:00 AM ONLY
export const AFTER_HOURS_SURCHARGE = 12.0;
export const LATE_NIGHT_START = 0; // 12:00 AM (midnight)
export const LATE_NIGHT_END = 4; // 4:00 AM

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
// NEW - Client Update 2 (Feb 7, 2026)
export const HOURLY_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 95.0, // Changed from $75
  [VehicleType.SUV]: 115.0, // Changed from $95
  [VehicleType.VAN_10]: 185.0, // Changed from $110
  [VehicleType.VAN_14]: 225.0, // Changed from $210
};

export const MINIMUM_HOURS = 3;
export const DOWNTOWN_SEATTLE_CENTER = { lat: 47.6062, lng: -122.3321 };
export const HOURLY_INCLUDED_RADIUS_MILES = 20.0; // Changed from 20
export const HOURLY_OVERAGE_RATE = 4.0; // New: $4/mile outside radius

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

// NEW: Routine Point-to-Point Rates
export const ROUTINE_BASE_RATES: Record<VehicleType, number> = {
  SEDAN: 95.0,
  SUV: 115.0, // Down from $130
  VAN_10: 235.0, // NEW
  VAN_14: 260.0, // NEW
};

// NEW: Routine Mileage Tiers
export const ROUTINE_MILEAGE_TIERS = [
  { startMile: 11, endMile: 20, rate: 3.85 }, // Changed from $3.00
  { startMile: 21, endMile: 30, rate: 4.0 }, // Same
  { startMile: 31, endMile: 45, rate: 4.25 }, // Changed from $5.50
  { startMile: 46, endMile: 65, rate: 4.5 }, // Changed from $6.00
];

// CHANGED: Fees
export const GRATUITY_PERCENTAGE = 0.2; // Was SERVICE_CHARGE_PERCENTAGE: 0.10
export const BOOKING_FEE = 3.0; // Was ADMIN_FEE: 5.0

// ===========================================
// SPECIAL EVENT SPLIT (NEW SERVICE TYPE)
//
// ===========================================

// Event Split Base Rates (same as Routine Point-to-Point)
// ⚠️ DEPRECATED - Use EVENT_SPLIT_PRICING instead
export const EVENT_SPLIT_BASE_RATES: Record<VehicleType, number> = {
  SEDAN: 85.0, // Updated Feb 2026
  SUV: 105.0, // Updated Feb 2026
  VAN_10: 215.0, // Updated Feb 2026
  VAN_14: 245.0, // Updated Feb 2026
};

export const EVENT_SPLIT_PREMIUMS: Record<VehicleType, number> = {
  SEDAN: 30.0, // Updated Feb 2026
  SUV: 60.0, // Updated Feb 2026
  VAN_10: 90.0, // Updated Feb 2026
  VAN_14: 120.0, // Updated Feb 2026
};

export const EVENT_SPLIT_INCLUDED_RADIUS_MILES = 15.0; // Changed from 30
export const EVENT_SPLIT_OVERAGE_RATES: Record<VehicleType, number> = {
  SEDAN: 3.5,
  SUV: 4.5,
  VAN_10: 5.5,
  VAN_14: 6.5,
};

// FBO/Private Aviation Premium Rates (includes first 15 miles)
export const FBO_BASE_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 115.0,
  [VehicleType.SUV]: 135.0,
  [VehicleType.VAN_10]: 215.0,
  [VehicleType.VAN_14]: 245.0,
};

export const FBO_INCLUDED_MILES = 15.0;
export const FBO_PER_MILE_RATE = 4.5;

// Deadhead Dispatch Fee
export const HEADQUARTERS_ZIP = '98101';
export const FREE_DISPATCH_RADIUS_MILES = 30.0;
export const DISPATCH_FEE_PER_MILE = 4.0;

// ===========================================
// WAIT TIME RATES (HOURLY SERVICE)
// ===========================================
// WAIT TIME BILLING (POINT-TO-POINT)
// ===========================================
export const WAIT_TIME_GRACE_MINUTES = 15; // Free waiting period

export const WAIT_TIME_PER_MINUTE: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 1.25, // $/minute after grace
  [VehicleType.SUV]: 1.5, // $/minute after grace
  [VehicleType.VAN_10]: 1.75, // $/minute after grace
  [VehicleType.VAN_14]: 1.75, // $/minute after grace
};

// WAIT TIME RATES (HOURLY SERVICE)
// Applied when hourly booking exceeds booked hours
export const HOURLY_WAIT_TIME_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 1.25, // $/minute
  [VehicleType.SUV]: 1.5, // $/minute
  [VehicleType.VAN_10]: 1.75, // $/minute
  [VehicleType.VAN_14]: 1.75, // $/minute
};

// ===========================================
// PIER / CRUISE TERMINAL PRICING
// ===========================================

// Recognized Pier Locations
export const PIER_LOCATIONS = ['PIER_66', 'PIER_91', 'PIER_69'] as const;
export type PierLocation = (typeof PIER_LOCATIONS)[number];

// Pier Pickup Surcharge (congestion/staging fee)
export const PIER_PICKUP_SURCHARGE = 25.0;

// Maximum distance for local pier rates (miles)
export const LOCAL_PIER_MAX_DISTANCE = 5.0;

// Local Pier Fixed Rates (Hotel ↔ Pier, under 5 miles)
// These are BASE rates - surcharge added separately for pier pickups
export const LOCAL_PIER_BASE_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 75.0,
  [VehicleType.SUV]: 100.0,
  [VehicleType.VAN_10]: 150.0,
  [VehicleType.VAN_14]: 175.0,
};

// Airport ↔ Pier Rates (SeaTac involved)
// These are BASE rates - surcharge added separately for pier pickups
export const AIRPORT_PIER_BASE_RATES: Record<VehicleType, number> = {
  [VehicleType.SEDAN]: 95.0,
  [VehicleType.SUV]: 115.0,
  [VehicleType.VAN_10]: 225.0,
  [VehicleType.VAN_14]: 275.0,
};

// Pier Location Details (for display and detection)
export const PIER_DETAILS: Record<
  string,
  { name: string; address: string; instructions: string }
> = {
  PIER_66: {
    name: 'Pier 66 (Bell Street Cruise Terminal)',
    address: '2225 Alaskan Way, Seattle, WA 98121',
    instructions:
      'DUE TO EXTREME TERMINAL CONGESTION, YOUR CHAUFFEUR WILL BE STAGED IN THE DESIGNATED GROUND TRANSPORTATION AREA. PLEASE DO NOT NOTIFY YOUR DRIVER UNTIL YOU HAVE RETRIEVED ALL LUGGAGE AND ARE STANDING AT THE CURB.',
  },
  PIER_91: {
    name: 'Pier 91 (Smith Cove Cruise Terminal)',
    address: '2001 W Garfield St, Seattle, WA 98119',
    instructions:
      'DUE TO EXTREME TERMINAL CONGESTION, YOUR CHAUFFEUR WILL BE STAGED IN THE DESIGNATED GROUND TRANSPORTATION AREA. PLEASE DO NOT NOTIFY YOUR DRIVER UNTIL YOU HAVE RETRIEVED ALL LUGGAGE AND ARE STANDING AT THE CURB.',
  },
  PIER_69: {
    name: 'Pier 69 (Victoria Clipper Terminal)',
    address: '2701 Alaskan Way, Seattle, WA 98121',
    instructions:
      'YOUR DRIVER WILL MEET YOU AT THE DESIGNATED LOADING ZONE ON ALASKAN WAY.',
  },
};

// =================

export const EVENT_SPLIT_PRICING = {
  // Base rates now include first 15 miles
  BASE_RATES_15_MILES: {
    EXECUTIVE_SEDAN: 85.0,
    LUXURY_SUV: 105.0,
    EXECUTIVE_VAN_10: 215.0,
    EXECUTIVE_VAN_14: 245.0,
  },

  // Event premium applied ONLY to return leg (pickup)
  EVENT_PREMIUM: {
    EXECUTIVE_SEDAN: 30.0,
    LUXURY_SUV: 60.0,
    EXECUTIVE_VAN_10: 90.0,
    EXECUTIVE_VAN_14: 120.0,
  },

  // Overage charges per mile beyond 15 miles
  OVERAGE_PER_MILE: {
    EXECUTIVE_SEDAN: 3.5,
    LUXURY_SUV: 4.5,
    EXECUTIVE_VAN_10: 5.5,
    EXECUTIVE_VAN_14: 6.5,
  },

  INCLUDED_MILES: 15,
  GRATUITY_RATE: 0.2,
  BOOKING_FEE: 3.0,
};

export const SEATTLE_VENUES = [
  {
    id: 'lumen-field',
    name: 'Lumen Field (Seahawks, Sounders, Major Concerts)',
    address: 'Lumen Field, 800 Occidental Ave S, Seattle, WA 98134',
    meetingPoint: '1st Ave S & S Royal Brougham Way (Near Silver Cloud Hotel)',
    coordinates: { lat: 47.5952, lng: -122.3316 },
  },
  {
    id: 'tmobile-park',
    name: 'T-Mobile Park (Mariners, Major Concerts)',
    address: 'T-Mobile Park, 1250 1st Avenue S, Seattle, WA 98134',
    meetingPoint: 'S Atlantic St & 1st Ave S (South of the ballpark)',
    coordinates: { lat: 47.5914, lng: -122.3325 },
  },
  {
    id: 'climate-pledge',
    name: 'Climate Pledge Arena (Kraken, Storm, Concerts)',
    address: 'Climate Pledge Arena, 334 1st Ave N, Seattle, WA 98109',
    meetingPoint: 'Thomas St & Taylor Ave N (East of the arena)',
    coordinates: { lat: 47.6221, lng: -122.354 },
  },
  {
    id: 'husky-stadium',
    name: 'Husky Stadium (UW Football)',
    address: 'Husky Stadium, 3800 Montlake Blvd NE, Seattle, WA 98195',
    meetingPoint: 'Montlake Blvd NE & NE Pacific St',
    coordinates: { lat: 47.6501, lng: -122.3015 },
  },
  {
    id: 'benaroya-hall',
    name: 'Benaroya Hall (Symphony/Gala events)',
    address: 'Benaroya Hall, 200 University St, Seattle, WA 98101',
    meetingPoint: '3rd Ave & University St',
    coordinates: { lat: 47.6076, lng: -122.3331 },
  },
  {
    id: 'mccaw-hall',
    name: 'McCaw Hall / Seattle Center (Opera/Ballet)',
    address: 'McCaw Hall, 321 Mercer St, Seattle, WA 98109',
    meetingPoint: 'Mercer St & 4th Ave N',
    coordinates: { lat: 47.6244, lng: -122.3527 },
  },
  {
    id: 'wamu-theater',
    name: 'Wamu Theater (Concerts/Events adjacent to Lumen)',
    address: 'WaMu Theater, 800 Occidental Ave S, Seattle, WA 98134',
    meetingPoint: '1st Ave S & S Royal Brougham Way',
    coordinates: { lat: 47.5948, lng: -122.3318 },
  },
  {
    id: 'custom',
    name: 'Custom Location',
    address: '',
    meetingPoint: 'To be coordinated with chauffeur',
    coordinates: null,
  },
];
