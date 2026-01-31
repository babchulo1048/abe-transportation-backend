import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { PricingService } from './pricing.service';
import { DistanceService } from './distance.service';
import { CalculateQuoteDto } from './dto/calculate-quote.dto';
import { BetterAuthGuard } from '../auth/guards/better-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Public } from 'src/auth/guards/public.decorator';

@Controller('pricing')
@UseGuards(BetterAuthGuard, RolesGuard)
export class PricingController {
  constructor(
    private readonly pricingService: PricingService,
    private readonly distanceService: DistanceService,
  ) {}

  /**
   * Calculate a price quote
   * POST /pricing/calculate-quote
   */
  @Public()
  @Post('calculate-quote')
  calculateQuote(@Body() calculateQuoteDto: CalculateQuoteDto) {
    return this.pricingService.calculateQuote(calculateQuoteDto);
  }

  /**
   * Get pricing constants (for admin dashboard)
   * GET /pricing/constants
   */
  @Public()
  @Get('constants')
  getPricingConstants() {
    return this.pricingService.getPricingConstants();
  }

  @Public()
  @Post('validate-hourly-radius')
  async validateHourlyRadius(
    @Body() body: { pickupLocation: string; dropoffLocation: string },
  ) {
    return this.pricingService.validateHourlyBookingRadius(
      body.pickupLocation,
      body.dropoffLocation,
    );
  }

  /**
   * Geocode an address
   * GET /pricing/geocode?address=...
   */
  @Public()
  @Get('geocode')
  async geocode(@Query('address') address: string) {
    return this.distanceService.geocodeAddress(address);
  }

  /**
   * Get distance between two points
   * GET /pricing/distance?origin=...&destination=...
   */
  @Public()
  @Get('distance')
  async getDistance(
    @Query('origin') origin: string,
    @Query('destination') destination: string,
  ) {
    return this.distanceService.getDistanceMatrix(origin, destination);
  }

  /**
   * Get directions between two points
   * GET /pricing/directions?origin=...&destination=...
   */
  @Public()
  @Get('directions')
  async getDirections(
    @Query('origin') origin: string,
    @Query('destination') destination: string,
  ) {
    return this.distanceService.getDirections(origin, destination);
  }
}
