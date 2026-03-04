import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { PricingService } from './pricing.service';
import { DistanceService } from './distance.service';
import { CalculateQuoteDto } from './dto/calculate-quote.dto';
import { BetterAuthGuard } from '../auth/guards/better-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Public } from '../auth/guards/public.decorator';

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
  // @Post('calculate-quote')
  // calculateQuote(@Body() calculateQuoteDto: CalculateQuoteDto) {
  //   return this.pricingService.calculateQuote(calculateQuoteDto);
  // }
  @Post('calculate-quote')
  async calculateQuote(@Body() dto: CalculateQuoteDto) {
    console.log('📥 Controller Received DTO:', {
      serviceType: dto.serviceType,
      pierPickup: dto.pierPickup,
      pierDropoff: dto.pierDropoff,
      pierPickupValue: dto.pierPickup,
      pierPickupType: typeof dto.pierPickup,
    });
    // Handle Event Split service type
    // Handle Event Split service type (one-way or both legs)
    if (dto.serviceType === 'SPECIAL_EVENT_SPLIT') {
      return this.pricingService.calculateEventSplitQuote({
        serviceType: dto.serviceType,
        vehicleType: dto.vehicleType,
        distance: dto.distance,
        pickupDate: dto.pickupDate,
        pickupTime: dto.pickupTime,
        returnDate: dto.returnDate,
        returnTime: dto.returnTime,
        waitTimeMinutes: dto.waitTimeMinutes,
        meetAndGreet: dto.meetAndGreet,
        childSeatRearFacing: dto.childSeatRearFacing,
        childSeatForwardFacing: dto.childSeatForwardFacing,
        boosterSeat: dto.boosterSeat,
        mode: dto.mode,
      });
    }

    // If round trip, calculate both legs
    if (dto.isRoundTrip && dto.returnDate && dto.returnTime) {
      return await this.pricingService.calculateRoundTripQuote({
        serviceType: dto.serviceType,
        vehicleType: dto.vehicleType,
        distance: dto.distance,
        pickupDate: dto.pickupDate,
        pickupTime: dto.pickupTime,
        airportCode: dto.airportCode,
        pickupLocation: dto.pickupLocation, // ✅ ADD THIS
        dropoffLocation: dto.dropoffLocation, // ✅ ADD THIS
        meetAndGreet: dto.meetAndGreet,
        childSeatRearFacing: dto.childSeatRearFacing,
        childSeatForwardFacing: dto.childSeatForwardFacing,
        boosterSeat: dto.boosterSeat,
        petTransport: dto.petTransport,
        hours: dto.hours,
        stops: dto.stops,
        waitTimeMinutes: dto.waitTimeMinutes, // ✅ ADD THIS
        pierPickup: dto.pierPickup, // ✅ ADD THIS
        pierDropoff: dto.pierDropoff, // ✅ ADD THIS
        returnDate: dto.returnDate,
        returnTime: dto.returnTime,
        returnDistance: dto.returnDistance,
        returnStops: dto.returnStops,
      });
    }

    // Otherwise, regular one-way quote
    return await this.pricingService.calculateQuote({
      serviceType: dto.serviceType,
      vehicleType: dto.vehicleType,
      distance: dto.distance,
      pickupDate: dto.pickupDate,
      pickupTime: dto.pickupTime,
      airportCode: dto.airportCode,
      meetAndGreet: dto.meetAndGreet,
      childSeatRearFacing: dto.childSeatRearFacing,
      childSeatForwardFacing: dto.childSeatForwardFacing,
      boosterSeat: dto.boosterSeat,
      petTransport: dto.petTransport,
      hours: dto.hours,
      stops: dto.stops,
      pickupLocation: dto.pickupLocation,
      waitTimeMinutes: dto.waitTimeMinutes,
      pierPickup: dto.pierPickup, // ✅ ADD THIS
      pierDropoff: dto.pierDropoff, // ✅ ADD THIS
    });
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
