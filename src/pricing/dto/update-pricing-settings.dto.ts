import { IsNumber, IsInt, IsOptional, Min } from 'class-validator';

export class UpdatePricingSettingsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  baseFare?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  perMileRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourlyRate?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  minimumHours?: number;
}
