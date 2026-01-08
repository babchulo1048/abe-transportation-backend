import { IsUUID, IsNumber, Min } from 'class-validator';

export class CreatePaymentDto {
  @IsUUID()
  bookingId: string;

  @IsNumber()
  @Min(0.01)
  amount: number;
}
