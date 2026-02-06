import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class ChargeAccountDto {
  @IsString()
  @IsNotEmpty()
  accountNumber: string;

  @IsString()
  @IsOptional()
  notes?: string;
}
