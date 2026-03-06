import {
  IsString,
  IsNotEmpty,
  IsDateString,
  IsOptional,
  IsEnum,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum VehicleType {
  EXECUTIVE_SEDAN = 'EXECUTIVE_SEDAN',
  LUXURY_SUV = 'LUXURY_SUV',
  EXECUTIVE_VAN_10 = 'EXECUTIVE_VAN_10',
  EXECUTIVE_VAN_14 = 'EXECUTIVE_VAN_14',
}

class LocationDto {
  @IsString()
  @IsNotEmpty()
  address: string;

  @IsOptional()
  lat?: number;

  @IsOptional()
  lng?: number;
}

class LegDto {
  @ValidateNested()
  @Type(() => LocationDto)
  pickup: LocationDto;

  @ValidateNested()
  @Type(() => LocationDto)
  dropoff: LocationDto;

  @IsDateString()
  scheduledTime: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateEventSplitBookingDto {
  @ValidateNested()
  @Type(() => LegDto)
  leg1: LegDto; // Drop-off to venue

  @ValidateNested()
  @Type(() => LegDto)
  leg2: LegDto; // Pickup from venue

  @IsEnum(VehicleType)
  vehicleType: VehicleType;

  @IsString()
  @IsNotEmpty()
  venueId: string; // Must match SEATTLE_VENUES id

  @IsOptional()
  @IsString()
  customVenueAddress?: string; // Required if venueId === 'custom'

  @IsString()
  @IsNotEmpty()
  customerName: string;

  @IsString()
  @IsNotEmpty()
  customerEmail: string;

  @IsString()
  @IsNotEmpty()
  customerPhone: string;

  @IsOptional()
  @IsString()
  specialInstructions?: string;

  @IsOptional()
  @IsString()
  mode?: 'DROPOFF' | 'PICKUP' | 'BOTH';
}
