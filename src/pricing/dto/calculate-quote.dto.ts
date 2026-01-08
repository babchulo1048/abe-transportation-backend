import {
  IsEnum,
  IsString,
  IsOptional,
  IsInt,
  Min,
  ValidateIf,
} from 'class-validator';
import { BookingType } from '@prisma/client';

export class CalculateQuoteDto {
  @IsEnum(BookingType)
  type: BookingType;

  // Required for AIRPORT_TRANSFER
  @ValidateIf((o) => o.type === 'AIRPORT_TRANSFER')
  @IsString()
  pickupAddress?: string;

  @ValidateIf((o) => o.type === 'AIRPORT_TRANSFER')
  @IsString()
  dropoffAddress?: string;

  // Required for HOURLY_CHARTER
  @ValidateIf((o) => o.type === 'HOURLY_CHARTER')
  @IsInt()
  @Min(1)
  hours?: number;
}
