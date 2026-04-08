import {
  IsString,
  IsEmail,
  IsOptional,
  IsInt,
  IsEnum,
  MinLength,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { VehicleType } from '@prisma/client';

export class RegisterChauffeurDto {
  // Identity
  @IsString()
  @MinLength(2)
  fullName: string;

  @IsString()
  @MinLength(1)
  nickname: string;

  @IsString()
  mobile: string;

  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  // Vehicle
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2030)
  vehicleYear: number;

  @IsString()
  vehicleMake: string;

  @IsString()
  vehicleModel: string;

  @IsString()
  vehicleColor: string;

  @IsString()
  vehiclePlate: string;

  @IsEnum(VehicleType)
  vehicleCategory: VehicleType;

  // License
  @IsString()
  licenseNumber: string;

  @IsString()
  licenseExpiryDate: string;

  @IsString()
  insuranceExpiryDate: string;
}
