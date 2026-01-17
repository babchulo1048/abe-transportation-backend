import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { PricingService } from './pricing.service';
import { DistanceService } from './distance.service';
import { CalculateQuoteDto } from './dto/calculate-quote.dto';
import { UpdatePricingSettingsDto } from './dto/update-pricing-settings.dto';
import { BetterAuthGuard } from '../auth/guards/better-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/guards/public.decorator';
import { UserRole } from '@prisma/client';

@Controller('pricing')
@UseGuards(BetterAuthGuard, RolesGuard)
export class PricingController {
  constructor(
    private readonly pricingService: PricingService,
    private readonly distanceService: DistanceService,
  ) {}

  @Public()
  @Post('calculate-quote')
  calculateQuote(@Body() dto: CalculateQuoteDto) {
    return this.pricingService.calculateQuote(dto);
  }

  @Public()
  @Get('geocode')
  async geocodeAddress(@Query('address') address: string) {
    if (!address) {
      throw new BadRequestException('Address query parameter is required');
    }
    return this.distanceService.geocodeAddress(address);
  }

  @Public()
  @Get('distance')
  async getDistance(
    @Query('origin') origin: string,
    @Query('destination') destination: string,
  ) {
    if (!origin || !destination) {
      throw new BadRequestException(
        'Origin and destination query parameters are required',
      );
    }
    return this.distanceService.getDistanceMatrix(origin, destination);
  }

  @Public()
  @Get('directions')
  async getDirections(
    @Query('origin') origin: string,
    @Query('destination') destination: string,
  ) {
    if (!origin || !destination) {
      throw new BadRequestException(
        'Origin and destination query parameters are required',
      );
    }
    return this.distanceService.getDirections(origin, destination);
  }

  @Get('settings')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  getSettings() {
    return this.pricingService.getSettings();
  }

  @Patch('settings')
  @Roles(UserRole.ADMIN)
  updateSettings(@Body() dto: UpdatePricingSettingsDto) {
    return this.pricingService.updateSettings(dto);
  }
}
