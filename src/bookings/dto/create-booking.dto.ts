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
  ValidateIf,
  Min,
  Max,
  MaxLength,
  IsDateString,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BookingType } from '@prisma/client';

export class BookingStopDto {
  @IsString()
  @MaxLength(500)
  address: string;

  @IsInt()
  @Min(1)
  @Max(5)
  stopOrder: number;
}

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

  // Multi-stop feature
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BookingStopDto)
  stops?: BookingStopDto[];

  @IsUUID()
  vehicleId?: string;
}
