import {
  IsEnum,
  IsString,
  IsDateString,
  IsOptional,
  MaxLength,
} from 'class-validator';
import { BookingStatus } from '@prisma/client';

export class UpdateBookingDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  pickupAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  dropoffAddress?: string;

  @IsOptional()
  @IsDateString()
  pickupDateTime?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  specialInstructions?: string;

  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;

  @IsOptional()
  @IsEnum(BookingStatus)
  bookingStatus?: BookingStatus;
}
