import {
  IsEnum,
  IsString,
  IsDateString,
  IsOptional,
  IsNumber,
  IsBoolean,
  IsEmail,
  MaxLength,
  Min,
  Max,
  IsIn,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { BookingStatus, ServiceType } from '@prisma/client';
import { Type } from 'class-transformer';

export class UpdateStopDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @MaxLength(500)
  address: string;

  @IsNumber()
  @Min(1)
  @Max(5)
  stopOrder: number;
}

export class UpdateBookingDto {
  // === PASSENGER INFORMATION ===
  @IsOptional()
  @IsString()
  @MaxLength(200)
  passengerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  passengerPhone?: string;

  @IsOptional()
  @IsEmail()
  passengerEmail?: string;

  // === TRIP DETAILS ===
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
  @IsEnum(ServiceType)
  serviceType?: ServiceType;

  @IsOptional()
  @IsString()
  @IsIn(['SEDAN', 'SUV', 'VAN_10', 'VAN_14'])
  vehicleType?: string;

  @IsOptional()
  @IsString()
  @IsIn(['SEA', 'PAE', 'BFI'])
  airportCode?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  distanceMiles?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(14) // Max 14 passengers (Van XL capacity)
  passengerCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(20) // Max 20 luggage (Van XL capacity) - hard stop in service
  luggageCount?: number;

  @IsOptional()
  @IsString()
  @IsIn(['STANDARD', 'PAE'])
  rateType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(24)
  hours?: number;

  // === ADD-ONS ===
  @IsOptional()
  @IsBoolean()
  meetAndGreet?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  childSeatRearFacing?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  childSeatForwardFacing?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  boosterSeat?: number;

  @IsOptional()
  @IsBoolean()
  petTransport?: boolean;

  // === PRICING (Admin Override) ===
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  baseFare?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  serviceCharge?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  bookingAdminFee?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  afterHoursSurcharge?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  holidaySurcharge?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  estimatedTotal?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  finalQuoteAmount?: number;

  // === WAIT TIME (Point-to-Point Post-Trip) ===
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(240) // Max 4 hours wait time
  waitTimeMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  waitTimeFee?: number;

  // === PIER/CRUISE ===
  @IsOptional()
  @IsString()
  pierPickup?: string;

  @IsOptional()
  @IsString()
  pierDropoff?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  pierSurcharge?: number;

  // === NOTES & STATUS ===
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  specialInstructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  adminReviewNotes?: string;

  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;

  @IsOptional()
  @IsEnum(BookingStatus)
  bookingStatus?: BookingStatus;

  // === MULTI-STOP ===
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateStopDto)
  stops?: UpdateStopDto[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  additionalStopFee?: number;
}
