import {
  IsString,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsEnum,
  IsOptional,
} from 'class-validator';
import { VehicleStatus } from '@prisma/client';

export class CreateVehicleDto {
  @IsString()
  @MaxLength(50)
  make: string;

  @IsString()
  @MaxLength(50)
  model: string;

  @IsInt()
  @Min(1990)
  @Max(new Date().getFullYear() + 1)
  year: number;

  @IsString()
  @MaxLength(30)
  color: string;

  @IsString()
  @MaxLength(20)
  licensePlate: string;

  @IsInt()
  @Min(1)
  @Max(20)
  capacity: number;

  @IsEnum(VehicleStatus)
  @IsOptional()
  status?: VehicleStatus;
}
