import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsBoolean,
  IsInt,
  Min,
  Max,
} from 'class-validator';

export enum ServiceType {
  AIRPORT_TRANSFER = 'AIRPORT_TRANSFER',
  POINT_TO_POINT = 'POINT_TO_POINT',
  CRUISE_LEISURE = 'CRUISE_LEISURE',
  SPECIAL_EVENTS = 'SPECIAL_EVENTS',
  AS_DIRECTED_HOURLY = 'AS_DIRECTED_HOURLY',
  SPECIAL_EVENT_SPLIT = 'SPECIAL_EVENT_SPLIT',
}

export enum VehicleType {
  SEDAN = 'SEDAN',
  SUV = 'SUV',
  VAN_10 = 'VAN_10',
  VAN_14 = 'VAN_14',
}

export class CalculateQuoteDto {
  @IsEnum(ServiceType)
  serviceType: ServiceType;

  @IsEnum(VehicleType)
  vehicleType: VehicleType;

  @IsNumber()
  @Min(0)
  distance: number; // in miles

  @IsString()
  pickupDate: string; // YYYY-MM-DD

  @IsString()
  pickupTime: string; // HH:MM

  @IsOptional()
  @IsString()
  airportCode?: string; // SEA, PAE, BFI

  // Premium upgrades
  @IsOptional()
  @IsBoolean()
  meetAndGreet?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5)
  childSeatRearFacing?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5)
  childSeatForwardFacing?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5)
  boosterSeat?: number;

  @IsOptional()
  @IsBoolean()
  petTransport?: boolean;

  // Hourly specific
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(24)
  hours?: number;

  // Multi-stop
  @IsOptional()
  stops?: { address: string; stopOrder: number }[];

  @IsOptional()
  returnStops?: { address: string; stopOrder: number }[];

  // Round Trip
  @IsOptional()
  @IsBoolean()
  isRoundTrip?: boolean;

  @IsOptional()
  @IsString()
  pickupLocation?: string;

  @IsOptional()
  @IsString()
  dropoffLocation?: string;

  @IsOptional()
  @IsString()
  returnDate?: string; // YYYY-MM-DD

  @IsOptional()
  @IsString()
  returnTime?: string; // HH:MM

  // 🆕 ADD: Return distance for round-trip pricing
  @IsOptional()
  @IsNumber()
  @Min(0)
  returnDistance?: number; // in miles (for return leg)

  // Event Split specific
  @IsOptional()
  @IsString()
  eventVenue?: string; // LUMEN_FIELD, T_MOBILE_PARK, CLIMATE_PLEDGE

  @IsOptional()
  @IsString()
  mode?: 'DROPOFF' | 'PICKUP' | 'BOTH'; // One-way or round trip event split

  // Wait time (NEW - for recalculation after trip)
  @IsOptional()
  @IsInt()
  @Min(0)
  waitTimeMinutes?: number;

  // Pier/Cruise (NEW)
  @IsOptional()
  @IsString()
  pierPickup?: string; // PIER_66, PIER_69, PIER_91

  @IsOptional()
  @IsString()
  pierDropoff?: string; // PIER_66, PIER_69, PIER_91
}
