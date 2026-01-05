import {
  IsString,
  IsDateString,
  MaxLength,
  MinLength,
  IsOptional,
} from 'class-validator';

export class UpdateDriverDto {
  @IsString()
  @MinLength(5)
  @MaxLength(50)
  @IsOptional()
  licenseNumber?: string;

  @IsDateString()
  @IsOptional()
  licenseExpiryDate?: string;

  @IsDateString()
  @IsOptional()
  insuranceExpiryDate?: string;
}
