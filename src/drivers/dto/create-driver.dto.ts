import {
  IsString,
  IsUUID,
  IsDateString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateDriverDto {
  @IsUUID()
  userId: string;

  @IsString()
  @MinLength(5)
  @MaxLength(50)
  licenseNumber: string;

  @IsDateString()
  licenseExpiryDate: string;

  @IsDateString()
  insuranceExpiryDate: string;
}
