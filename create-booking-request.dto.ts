import {
  IsEnum,
  IsString,
  IsEmail,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
  Max,
  IsDateString,
  IsObject,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum ServiceType {
  AIRPORT_TRANSFER = 'AIRPORT_TRANSFER',
  POINT_TO_POINT = 'POINT_TO_POINT',
  CRUISE_LEISURE = 'CRUISE_LEISURE',
  SPECIAL_EVENTS = 'SPECIAL_EVENTS',
  AS_DIRECTED_HOURLY = 'AS_DIRECTED_HOURLY',
  PRIVATE_AVIATION = 'PRIVATE_AVIATION', // Added
  FBO = 'FBO', // Added
}

export class CreateBookingRequestDto {
  // Service selection
  @IsEnum(ServiceType)
  serviceType: ServiceType;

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

  @IsOptional()
  @IsString()
  flightNumber?: string;

  @IsOptional()
  @IsString()
  airportCode?: string; // SEA, PAE, BFI

  @IsOptional()
  @IsString()
  cruiseTerminal?: string; // Pier 66, Pier 91

  // Vehicle selection
  @IsString()
  vehicleType: string; // 'SEDAN', 'SUV', 'VAN'

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  passengerCount?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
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

  @IsOptional()
  @IsIn(['commercial', 'private', 'regional'])
  airportType?: string;

  @IsOptional()
  @IsString()
  fboTerminal?: string;

  @IsOptional()
  @IsString()
  airlineCode?: string;

  @IsOptional()
  @IsString()
  flightNumber?: string;

  @IsOptional()
  @IsBoolean()
  hasGlobalEntry?: boolean;

  @IsOptional()
  @IsBoolean()
  carryOnOnly?: boolean;

  @IsOptional()
  @IsString()
  tailNumber?: string;

  @IsOptional()
  @IsString()
  pilotContact?: string;

  // Round Trip
  @IsOptional()
  @IsBoolean()
  isRoundTrip?: boolean;

  @IsOptional()
  @IsDateString()
  returnDate?: string; // YYYY-MM-DD

  @IsOptional()
  @IsString()
  returnTime?: string; // HH:MM
}
