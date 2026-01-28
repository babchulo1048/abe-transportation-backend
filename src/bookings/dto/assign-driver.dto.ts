import { IsUUID, IsOptional } from 'class-validator';

export class AssignDriverDto {
  @IsUUID()
  driverId: string;

  @IsUUID()
  @IsOptional()
  vehicleId?: string; // Admin can assign specific vehicle when assigning driver
}
