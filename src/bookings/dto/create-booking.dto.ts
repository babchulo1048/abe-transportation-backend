import {
  IsEnum,
  IsString,
  IsDateString,
  IsOptional,
  IsInt,
  Min,
  MaxLength,
  IsEmail,
  ValidateIf,
  IsUUID, // ADD THIS
} from 'class-validator';
import { BookingType } from '@prisma/client';

export class CreateBookingDto {
  @IsEnum(BookingType, {
    message: 'Type must be either AIRPORT_TRANSFER or HOURLY_CHARTER',
  })
  type: BookingType;

  @IsString()
  @MaxLength(100)
  passengerName: string;

  @IsString()
  @MaxLength(20)
  passengerPhone: string;

  @IsOptional()
  @IsEmail()
  passengerEmail?: string;

  @IsString()
  @MaxLength(500)
  pickupAddress: string;

  // Required for AIRPORT_TRANSFER, optional for HOURLY_CHARTER
  @ValidateIf((o) => o.type === 'AIRPORT_TRANSFER')
  @IsString()
  @MaxLength(500)
  dropoffAddress?: string;

  @IsDateString()
  pickupDateTime: string;

  // Required for HOURLY_CHARTER, must be at least 2 hours
  @ValidateIf((o) => o.type === 'HOURLY_CHARTER')
  @IsInt()
  @Min(2, { message: 'Hourly charter must be at least 2 hours' })
  hours?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  specialInstructions?: string;

  // ADD THIS NEW FIELD
  @IsOptional()
  @IsUUID()
  vehicleId?: string;
}
