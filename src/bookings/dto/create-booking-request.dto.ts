// Copy this file to: src/bookings/dto/create-booking-request.dto.ts

import {
  IsEnum,
  IsString,
  IsEmail,
  IsOptional,
  IsBoolean,
  IsInt,
  IsNumber,
  IsArray,
  ValidateNested,
  Min,
  Max,
  MaxLength,
  IsDateString,
  IsIn,
  ValidateIf,
  IsNotEmpty,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum TripDirection {
  ARRIVAL = 'ARRIVAL', // Pick up FROM airport
  DEPARTURE = 'DEPARTURE', // Drop off AT airport
}

export enum ServiceType {
  AIRPORT_TRANSFER = 'AIRPORT_TRANSFER',
  POINT_TO_POINT = 'POINT_TO_POINT',
  CRUISE_LEISURE = 'CRUISE_LEISURE',
  SPECIAL_EVENTS = 'SPECIAL_EVENTS',
  AS_DIRECTED_HOURLY = 'AS_DIRECTED_HOURLY',
  SPECIAL_EVENT_SPLIT = 'SPECIAL_EVENT_SPLIT',
  PRIVATE_AVIATION = 'PRIVATE_AVIATION', // Added
  FBO = 'FBO', // Added
}

// Multi-stop DTO
export class BookingStopDto {
  @IsString()
  @MaxLength(500)
  address: string;

  @IsInt()
  @Min(1)
  @Max(5)
  stopOrder: number;
}

export class CreateBookingRequestDto {
  // Service selection
  @IsEnum(ServiceType)
  serviceType: ServiceType;

  // Trip direction for COMMERCIAL airport transfers only (not private aviation)
  @ValidateIf(
    (o) =>
      o.serviceType === ServiceType.AIRPORT_TRANSFER &&
      o.airportType !== 'private',
  )
  @IsEnum(TripDirection, {
    message:
      'Trip direction must be either ARRIVAL or DEPARTURE for airport transfers',
  })
  tripDirection?: TripDirection;

  // Contact information
  @IsString()
  firstName: string;

  @IsString()
  lastName: string;

  @IsEmail()
  email: string;

  @IsString()
  phone: string;

  // Trip details
  @IsString()
  pickupLocation: string;

  @IsString()
  dropoffLocation: string;

  @IsDateString()
  pickupDate: string;

  @IsString()
  pickupTime: string;

  // Make flight number REQUIRED for airport transfers
  @ValidateIf((o) => o.serviceType === ServiceType.AIRPORT_TRANSFER)
  @IsOptional()
  @IsString()
  @MaxLength(20)
  flightNumber?: string;

  // FBO / Private Aviation Fields
  @IsOptional()
  @IsString()
  tailNumber?: string;

  @IsOptional()
  @IsString()
  fboTerminal?: string;

  @IsOptional()
  @IsBoolean()
  meetAndGreetPlaneside?: boolean; // false = Inside Lobby, true = Plane-side

  // Make airport code REQUIRED for airport transfers
  @IsOptional()
  @IsString()
  airportCode?: string; // SEA, PAE, BFI

  @IsOptional()
  @IsString()
  cruiseTerminal?: string; // Pier 66, Pier 91

  // Pier/Cruise specific locations
  @IsOptional()
  @IsString()
  pierPickup?: string;

  @IsOptional()
  @IsString()
  pierDropoff?: string;

  // Vehicle selection
  @IsString()
  vehicleType: string; // 'SEDAN', 'SUV', 'VAN'

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(14) // Max 14 passengers (Van XL capacity)
  passengerCount?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20) // Max 20 luggage (Van XL capacity) - hard stop in service
  luggageCount?: number;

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

  // Additional information
  @IsOptional()
  @IsString()
  specialInstructions?: string;

  // Guest or authenticated user
  @IsOptional()
  @IsString()
  userId?: string; // Optional if logged in

  // Distance and hours for pricing calculation
  @IsOptional()
  @IsNumber()
  @Min(0)
  distance?: number; // Distance in miles/kilometers

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(24)
  hours?: number; // Hours for hourly service

  // Multi-stop feature
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BookingStopDto)
  stops?: BookingStopDto[];

  @IsOptional()
  @IsIn(['commercial', 'private', 'regional'])
  airportType?: string;

  @IsOptional()
  @IsString()
  airlineCode?: string;

  @IsOptional()
  @IsBoolean()
  hasGlobalEntry?: boolean;

  @IsOptional()
  @IsBoolean()
  carryOnOnly?: boolean;

  @IsOptional()
  @IsString()
  pilotContact?: string;

  // Round Trip Support
  @IsOptional()
  @IsBoolean()
  isRoundTrip?: boolean;
  @IsOptional()
  @ValidateIf(
    (o) => o.returnPickupLocation && o.returnPickupLocation.length > 0,
  )
  @IsString()
  @MinLength(5, {
    message: 'Return pickup location must be at least 5 characters',
  })
  returnPickupLocation?: string;

  @IsOptional()
  @ValidateIf(
    (o) => o.returnDropoffLocation && o.returnDropoffLocation.length > 0,
  )
  @IsString()
  @MinLength(5, {
    message: 'Return dropoff location must be at least 5 characters',
  })
  returnDropoffLocation?: string;

  // 🆕 NEW: Return trip FBO terminal
  @IsOptional()
  @IsString()
  returnFboTerminal?: string;

  // 🆕 NEW: Return trip Meet & Greet
  @IsOptional()
  @IsBoolean()
  returnMeetAndGreet?: boolean;

  // 🆕 NEW: Airport Transfer return flight details
  @IsOptional()
  @IsString()
  @MaxLength(50)
  returnAirlineCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  returnFlightNumber?: string;

  @IsOptional()
  @IsBoolean()
  returnHasGlobalEntry?: boolean;

  @IsOptional()
  @IsString()
  meetingPointVenueId?: string;

  @IsOptional()
  @IsString()
  meetingPointAddress?: string;

  @IsOptional()
  @IsString()
  meetingPointNotes?: string;

  @IsOptional()
  @IsDateString()
  returnDate?: string; // YYYY-MM-DD

  @IsOptional()
  @IsString()
  returnTime?: string; // HH:MM

  @IsOptional()
  @IsNumber()
  @Min(0)
  returnDistance?: number; // Return trip distance in miles

  @IsOptional()
  @IsEmail()
  secondaryEmail?: string; // CC for travel arranger / exec assistant

  @IsOptional()
  @IsString()
  @MaxLength(5)
  countryCode?: string; // e.g., "+1", "+44"

  @IsOptional()
  @IsBoolean()
  whatsappEnabled?: boolean;
}
