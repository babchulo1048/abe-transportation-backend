import { Injectable, BadRequestException } from '@nestjs/common';
import {
  VehicleType,
  TIER_THRESHOLDS,
  STANDARD_BASE_RATES,
  PAE_BASE_RATES,
  MID_TIER_RATE,
  REGIONAL_RATE,
  LONG_DISTANCE_RATES,
  ADMIN_FEE,
  SERVICE_CHARGE_PERCENTAGE,
  AFTER_HOURS_SURCHARGE,
  AFTER_HOURS_START,
  AFTER_HOURS_END,
  HOLIDAY_SURCHARGE,
  HOLIDAYS,
  MEET_AND_GREET_FEE,
  CHILD_SEAT_FEE,
  BOOSTER_SEAT_FEE,
  HOURLY_RATES,
  MINIMUM_HOURS,
  CRUISE_FLAT_RATES,
  SPECIAL_EVENTS_PREMIUM,
  PAE_AIRPORTS,
  FBO_PREMIUM_AIRPORTS,
  ALL_PREMIUM_AIRPORTS,
  HOURLY_MAX_RADIUS_MILES,
  ADDITIONAL_STOP_FEE,
} from './constants/pricing.constants';
import {
  PricingInput,
  PricingBreakdown,
  TierCalculation,
} from './interfaces/pricing.interface';
import { DistanceService } from './distance.service';

@Injectable()
export class PricingService {
  constructor(private distanceService: DistanceService) {}
  /**
   * Main entry point for calculating a quote
   */
  calculateQuote(input: PricingInput): PricingBreakdown {
    const vehicleType = this.normalizeVehicleType(input.vehicleType);
    const isPAE = this.isPAEAirport(input.airportCode);
    const rateType = isPAE ? 'PAE' : 'STANDARD';

    let baseFareResult: TierCalculation;

    switch (input.serviceType) {
      case 'AIRPORT_TRANSFER':
      case 'POINT_TO_POINT':
        baseFareResult = this.calculateTieredFare(
          input.distance,
          vehicleType,
          isPAE,
        );
        break;

      case 'CRUISE_LEISURE':
        baseFareResult = this.calculateCruiseFare(input.distance, vehicleType);
        break;

      case 'SPECIAL_EVENTS':
        baseFareResult = this.calculateSpecialEventsFare(
          input.distance,
          vehicleType,
          isPAE,
        );
        break;

      case 'AS_DIRECTED_HOURLY':
        baseFareResult = this.calculateHourlyFare(
          input.hours || MINIMUM_HOURS,
          vehicleType,
        );
        break;

      default:
        throw new BadRequestException(
          `Unknown service type: ${input.serviceType}`,
        );
    }

    // Calculate surcharges
    const afterHoursSurcharge = this.calculateAfterHoursSurcharge(
      input.pickupTime,
    );
    const holidaySurcharge = this.calculateHolidaySurcharge(input.pickupDate);

    // Calculate add-ons
    const meetAndGreetFee = input.meetAndGreet ? MEET_AND_GREET_FEE : 0;
    const childSeatFees = this.calculateChildSeatFees(
      input.childSeatRearFacing,
      input.childSeatForwardFacing,
    );
    const boosterSeatFee = (input.boosterSeat || 0) * BOOSTER_SEAT_FEE;

    // Calculate additional stop fees
    const additionalStops = input.stops?.length || 0;
    const additionalStopFee = this.roundToTwo(
      additionalStops * ADDITIONAL_STOP_FEE,
    );

    // Calculate totals
    const subtotal = baseFareResult.subtotal;
    const serviceCharge = this.roundToTwo(
      (subtotal + additionalStopFee) * SERVICE_CHARGE_PERCENTAGE,
    );
    const adminFee = ADMIN_FEE;

    const estimatedTotal = this.roundToTwo(
      subtotal +
        additionalStopFee +
        serviceCharge +
        adminFee +
        afterHoursSurcharge +
        holidaySurcharge +
        meetAndGreetFee +
        childSeatFees +
        boosterSeatFee,
    );

    return {
      baseFare: baseFareResult.subtotal,
      tierApplied: baseFareResult.tier,
      distanceMiles: input.distance || 0,
      serviceCharge,
      adminFee,
      bookingAdminFee: adminFee,
      afterHoursSurcharge,
      holidaySurcharge,
      meetAndGreetFee,
      childSeatFees,
      boosterSeatFee,
      additionalStops, // ADD THIS
      additionalStopFee, // ADD THIS
      subtotal,
      estimatedTotal,
      vehicleType: vehicleType,
      serviceType: input.serviceType,
      rateType,
    };
  }

  /**
   * Validate hourly booking locations are within 20-mile radius of Seattle
   */
  async validateHourlyBookingRadius(
    pickupLocation: string,
    dropoffLocation: string,
  ): Promise<{
    valid: boolean;
    message?: string;
    distances?: { pickup: number; dropoff: number };
  }> {
    try {
      // Geocode both locations
      const pickupGeo =
        await this.distanceService.geocodeAddress(pickupLocation);
      const dropoffGeo =
        await this.distanceService.geocodeAddress(dropoffLocation);

      // Calculate distances from Seattle
      const pickupDistance = this.distanceService.calculateDistanceFromSeattle(
        pickupGeo.lat,
        pickupGeo.lng,
      );
      const dropoffDistance = this.distanceService.calculateDistanceFromSeattle(
        dropoffGeo.lat,
        dropoffGeo.lng,
      );

      // Check if both are within radius
      const pickupValid = pickupDistance <= HOURLY_MAX_RADIUS_MILES;
      const dropoffValid = dropoffDistance <= HOURLY_MAX_RADIUS_MILES;

      if (!pickupValid || !dropoffValid) {
        let message = `Hourly service is only available within ${HOURLY_MAX_RADIUS_MILES}-mile radius of Seattle. `;

        if (!pickupValid) {
          message += `Pickup location is ${pickupDistance} miles from Seattle. `;
        }
        if (!dropoffValid) {
          message += `Dropoff location is ${dropoffDistance} miles from Seattle.`;
        }

        return {
          valid: false,
          message,
          distances: { pickup: pickupDistance, dropoff: dropoffDistance },
        };
      }

      return {
        valid: true,
        distances: { pickup: pickupDistance, dropoff: dropoffDistance },
      };
    } catch (error) {
      // If geocoding fails, allow the booking (don't block due to technical issues)
      this.logger?.warn(`Hourly validation failed: ${error.message}`);
      return { valid: true };
    }
  }

  private logger = { warn: (msg: string) => console.warn(msg) }; // Add simple logger

  /**
   * 4-Tier Distance-Based Pricing Calculation
   */
  private calculateTieredFare(
    distance: number,
    vehicleType: VehicleType,
    isPAE: boolean,
  ): TierCalculation {
    // Tier 4: Long-distance (65.1+ miles) - Flat rate from mile 1
    if (distance >= TIER_THRESHOLDS.TIER_4_MIN) {
      const rate = LONG_DISTANCE_RATES[vehicleType];
      const subtotal = this.roundToTwo(distance * rate);
      return {
        tier: 'TIER_4',
        baseFare: subtotal,
        tier2Charge: 0,
        tier3Charge: 0,
        subtotal,
      };
    }

    // Get base rate (Tier 1)
    const baseRates = isPAE ? PAE_BASE_RATES : STANDARD_BASE_RATES;
    const baseFare = baseRates[vehicleType];

    // Tier 1: Base minimum (0-10 miles)
    if (distance <= TIER_THRESHOLDS.TIER_1_MAX) {
      return {
        tier: 'TIER_1',
        baseFare,
        tier2Charge: 0,
        tier3Charge: 0,
        subtotal: baseFare,
      };
    }

    // Tier 2: Mid-distance (10.1-30 miles)
    let tier2Charge = 0;
    let tier3Charge = 0;

    if (distance > TIER_THRESHOLDS.TIER_1_MAX) {
      const tier2Miles = Math.min(
        distance - TIER_THRESHOLDS.TIER_1_MAX,
        TIER_THRESHOLDS.TIER_2_MAX - TIER_THRESHOLDS.TIER_1_MAX,
      );
      tier2Charge = this.roundToTwo(tier2Miles * MID_TIER_RATE);
    }

    // Tier 3: Regional (30.1-65 miles)
    if (distance > TIER_THRESHOLDS.TIER_2_MAX) {
      const tier3Miles = distance - TIER_THRESHOLDS.TIER_2_MAX;
      tier3Charge = this.roundToTwo(tier3Miles * REGIONAL_RATE);
    }

    const subtotal = this.roundToTwo(baseFare + tier2Charge + tier3Charge);
    const tier = distance <= TIER_THRESHOLDS.TIER_2_MAX ? 'TIER_2' : 'TIER_3';

    return {
      tier,
      baseFare,
      tier2Charge,
      tier3Charge,
      subtotal,
    };
  }

  /**
   * Cruise/Leisure Fare - Flat rate or tiered if outside Seattle metro
   */
  private calculateCruiseFare(
    distance: number,
    vehicleType: VehicleType,
  ): TierCalculation {
    // If within 10 miles, use flat cruise rate
    if (distance <= TIER_THRESHOLDS.TIER_1_MAX) {
      const flatRate = CRUISE_FLAT_RATES[vehicleType];
      return {
        tier: 'CRUISE_FLAT',
        baseFare: flatRate,
        tier2Charge: 0,
        tier3Charge: 0,
        subtotal: flatRate,
      };
    }

    // Otherwise, use standard tiered pricing
    return this.calculateTieredFare(distance, vehicleType, false);
  }

  /**
   * Special Events - 20% premium on standard tiered fare
   */
  private calculateSpecialEventsFare(
    distance: number,
    vehicleType: VehicleType,
    isPAE: boolean,
  ): TierCalculation {
    const baseFareResult = this.calculateTieredFare(
      distance,
      vehicleType,
      isPAE,
    );
    const premium = this.roundToTwo(
      baseFareResult.subtotal * SPECIAL_EVENTS_PREMIUM,
    );
    const subtotal = this.roundToTwo(baseFareResult.subtotal + premium);

    return {
      tier: `${baseFareResult.tier}_SPECIAL`,
      baseFare: baseFareResult.baseFare,
      tier2Charge: baseFareResult.tier2Charge,
      tier3Charge: baseFareResult.tier3Charge + premium, // Include premium in tier3 for clarity
      subtotal,
    };
  }

  /**
   * Hourly (As-Directed) Fare
   */
  private calculateHourlyFare(
    hours: number,
    vehicleType: VehicleType,
  ): TierCalculation {
    const effectiveHours = Math.max(hours, MINIMUM_HOURS);
    const hourlyRate = HOURLY_RATES[vehicleType];
    const subtotal = this.roundToTwo(effectiveHours * hourlyRate);

    return {
      tier: 'HOURLY',
      baseFare: subtotal,
      tier2Charge: 0,
      tier3Charge: 0,
      subtotal,
    };
  }

  /**
   * After-Hours Surcharge (12 AM - 4 AM)
   */
  private calculateAfterHoursSurcharge(pickupTime: string): number {
    if (!pickupTime) return 0;

    const hour = parseInt(pickupTime.split(':')[0], 10);
    if (hour >= AFTER_HOURS_START && hour < AFTER_HOURS_END) {
      return AFTER_HOURS_SURCHARGE;
    }
    return 0;
  }

  /**
   * Holiday Surcharge
   */
  private calculateHolidaySurcharge(pickupDate: string): number {
    if (!pickupDate) return 0;

    const dateStr = pickupDate.substring(0, 10); // YYYY-MM-DD
    if (HOLIDAYS.includes(dateStr)) {
      return HOLIDAY_SURCHARGE;
    }
    return 0;
  }

  /**
   * Child Seat Fees
   */
  private calculateChildSeatFees(
    rearFacing?: number,
    forwardFacing?: number,
  ): number {
    const totalSeats = (rearFacing || 0) + (forwardFacing || 0);
    return totalSeats * CHILD_SEAT_FEE;
  }

  /**
   * Check if airport is PAE (premium rates)
   */
  // private isPAEAirport(airportCode?: string): boolean {
  //   if (!airportCode) return false;
  //   return PAE_AIRPORTS.includes(airportCode.toUpperCase());
  // }
  private isPAEAirport(
    airportCode?: string,
    pickupAddress?: string,
    dropoffAddress?: string,
  ): boolean {
    // Check explicit airport code against ALL premium airports
    if (
      airportCode &&
      ALL_PREMIUM_AIRPORTS.includes(airportCode.toUpperCase())
    ) {
      return true;
    }

    // Auto-detect from addresses
    const premiumKeywords = [
      'paine field',
      'pae',
      'everett airport',
      'snohomish county airport',
      'boeing field',
      'bfi',
      'renton municipal',
      'harvey field',
      'tacoma narrows',
      'olympia regional',
      'bellingham',
      'arlington municipal',
      'lake union seaplane',
      'lake washington seaplane',
      'kenmore air',
      'bremerton national',
    ];
    const addresses =
      `${pickupAddress || ''} ${dropoffAddress || ''}`.toLowerCase();

    return premiumKeywords.some((keyword) => addresses.includes(keyword));
  }

  /**
   * Normalize vehicle type string to enum
   */
  private normalizeVehicleType(vehicleType: string | VehicleType): VehicleType {
    const normalized = vehicleType.toUpperCase().replace('-', '_');

    // Handle legacy 'VAN' type - default to VAN_10
    if (normalized === 'VAN') {
      return VehicleType.VAN_10;
    }

    if (Object.values(VehicleType).includes(normalized as VehicleType)) {
      return normalized as VehicleType;
    }

    throw new BadRequestException(`Invalid vehicle type: ${vehicleType}`);
  }

  /**
   * Round to 2 decimal places
   */
  private roundToTwo(num: number): number {
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  /**
   * Get all pricing constants (for admin dashboard)
   */
  getPricingConstants() {
    return {
      tiers: TIER_THRESHOLDS,
      standardBaseRates: STANDARD_BASE_RATES,
      paeBaseRates: PAE_BASE_RATES,
      midTierRate: MID_TIER_RATE,
      regionalRate: REGIONAL_RATE,
      longDistanceRates: LONG_DISTANCE_RATES,
      hourlyRates: HOURLY_RATES,
      cruiseFlatRates: CRUISE_FLAT_RATES,
      fees: {
        adminFee: ADMIN_FEE,
        serviceChargePercentage: SERVICE_CHARGE_PERCENTAGE,
        afterHoursSurcharge: AFTER_HOURS_SURCHARGE,
        holidaySurcharge: HOLIDAY_SURCHARGE,
        meetAndGreetFee: MEET_AND_GREET_FEE,
        childSeatFee: CHILD_SEAT_FEE,
        boosterSeatFee: BOOSTER_SEAT_FEE,
      },
      specialEventsPremium: SPECIAL_EVENTS_PREMIUM,
      minimumHours: MINIMUM_HOURS,
      holidays: HOLIDAYS,
    };
  }
}
