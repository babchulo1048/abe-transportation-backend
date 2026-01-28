import { PartialType } from '@nestjs/mapped-types';
import { CreateBookingRequestDto } from './create-booking-request.dto';
import { IsOptional, IsEnum, IsDecimal, IsString } from 'class-validator';

export class UpdateBookingDto extends PartialType(CreateBookingRequestDto) {
  @IsOptional()
  @IsEnum(['PENDING_REVIEW', 'QUOTE_SENT', 'QUOTE_APPROVED', 'PAYMENT_RECEIVED', 'CONFIRMED', 'DRIVER_ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REJECTED'])
  bookingStatus?: string;

  @IsOptional()
  @IsDecimal()
  finalQuoteAmount?: number;

  @IsOptional()
  @IsString()
  adminReviewNotes?: string;
}

