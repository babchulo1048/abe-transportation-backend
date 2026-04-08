import { IsUUID, IsOptional, IsBoolean } from 'class-validator';

export class AssignDriverDto {
  @IsUUID()
  driverId: string;

  @IsUUID()
  @IsOptional()
  vehicleId?: string; // Admin can assign specific vehicle when assigning driver

  @IsBoolean()
  @IsOptional()
  suvAtSedanRate?: boolean; // Dispatch SUV chauffeur at Sedan pricing
}
