import { Injectable, BadRequestException } from '@nestjs/common';
import {
  VehicleType,
  STANDARD_BASE_RATES,
  PAE_BASE_RATES,
  MILEAGE_TIERS,
  LONG_DISTANCE_THRESHOLD,
  LONG_DISTANCE_RATES,
  ADMIN_FEE,
  SERVICE_CHARGE_PERCENTAGE,
  AFTER_HOURS_SURCHARGE,
  LATE_NIGHT_START, // 🆕 CHANGED
  LATE_NIGHT_END, // 🆕 CHANGED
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
  ADDITIONAL_STOP_FEE,
  ROUTINE_BASE_RATES,
  ROUTINE_MILEAGE_TIERS,
  GRATUITY_PERCENTAGE,
  BOOKING_FEE,
  HOURLY_INCLUDED_RADIUS_MILES,
  HOURLY_OVERAGE_RATE,
  DOWNTOWN_SEATTLE_CENTER,
  EVENT_SPLIT_BASE_RATES,
  EVENT_SPLIT_PREMIUMS,
  EVENT_SPLIT_INCLUDED_RADIUS_MILES,
  EVENT_SPLIT_OVERAGE_RATES,
  FBO_BASE_RATES,
  FBO_INCLUDED_MILES,
  FBO_PER_MILE_RATE,
  WAIT_TIME_GRACE_MINUTES,
  WAIT_TIME_PER_MINUTE,
  PIER_LOCATIONS,
  PierLocation,
  PIER_PICKUP_SURCHARGE,
  LOCAL_PIER_MAX_DISTANCE,
  LOCAL_PIER_BASE_RATES,
  AIRPORT_PIER_BASE_RATES,
  EVENT_SPLIT_PRICING,
  SEATTLE_VENUES,
} from './constants/pricing.constants';
import {
  PricingInput,
  PricingBreakdown,
  TierCalculation,
} from './interfaces/pricing.interface';
import { DistanceService } from './distance.service';

// ✅ ADD THIS INTERFACE
interface PremiumAddOns {
  meetAndGreet?: boolean;
  childSeatRearFacing?: number;
  childSeatForwardFacing?: number;
  boosterSeat?: number;
  petTransport?: boolean;
}

@Injectable()
export class PricingService {
  constructor(private readonly distanceService: DistanceService) {}
  /**
   * Main entry point for calculating a quote
   */
  async calculateQuote(input: PricingInput): Promise<PricingBreakdown> {
    const vehicleType = this.normalizeVehicleType(input.vehicleType);
    const isPAE = this.isPAEAirport(input.airportCode);
    const rateType = isPAE ? 'PAE' : 'STANDARD';

    // Check if this is an FBO/Private airport - BEFORE switch statement
    const isFBOAirport =
      input.airportCode &&
      (FBO_PREMIUM_AIRPORTS.includes(input.airportCode) ||
        PAE_AIRPORTS.includes(input.airportCode));

    // Route to FBO pricing if applicable
    if (input.serviceType === 'AIRPORT_TRANSFER' && isFBOAirport) {
      return await this.calculateFBOFare(
        input.pickupLocation || '',
        vehicleType,
        input.distance,
        input.pickupDate,
        input.pickupTime,
        {
          meetAndGreet: input.meetAndGreet,
          childSeatRearFacing: input.childSeatRearFacing,
          childSeatForwardFacing: input.childSeatForwardFacing,
          boosterSeat: input.boosterSeat,
          petTransport: input.petTransport,
        },
      );
    }

    let baseFareResult: TierCalculation;

    switch (input.serviceType) {
      // case 'AIRPORT_TRANSFER':
      // case 'POINT_TO_POINT':
      //   baseFareResult = this.calculateTieredFare(
      //     input.distance,
      //     vehicleType,
      //     isPAE,
      //   );
      //   break;
      case 'AIRPORT_TRANSFER':
        baseFareResult = this.calculateTieredFare(
          input.distance,
          vehicleType,
          isPAE,
        );
        break;

      case 'POINT_TO_POINT':
        return await this.calculateRoutinePointToPointFare(
          input.pickupLocation || '',
          input.dropoffLocation || '',
          vehicleType,
          input.distance,
          input.pickupDate,
          input.pickupTime,
          {
            meetAndGreet: input.meetAndGreet,
            childSeatRearFacing: input.childSeatRearFacing,
            childSeatForwardFacing: input.childSeatForwardFacing,
            boosterSeat: input.boosterSeat,
            petTransport: input.petTransport,
          },
          input.stops || [],
          input.waitTimeMinutes || 0,
        );
      case 'CRUISE_LEISURE':
        // ✅ ADD THIS LOG
        console.log('🔍 CRUISE_LEISURE Case - Input Object:', {
          'input.pierPickup': input.pierPickup,
          'input.pierDropoff': input.pierDropoff,
          'typeof input.pierPickup': typeof input.pierPickup,
          'input object keys': Object.keys(input),
          'full input': input,
        });
        return this.calculateCruiseFare(
          vehicleType,
          input.distance || 10, // ✅ FIXED: use input.distance
          input.pickupDate, // ✅ FIXED: use input.pickupDate
          input.pickupTime, // ✅ FIXED: use input.pickupTime
          {
            // ✅ FIXED: construct addOns object
            meetAndGreet: input.meetAndGreet,
            childSeatRearFacing: input.childSeatRearFacing,
            childSeatForwardFacing: input.childSeatForwardFacing,
            boosterSeat: input.boosterSeat,
            petTransport: input.petTransport,
          },
          input.pierPickup,
          input.pierDropoff,
          input.airportCode === 'SEA',
        );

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
          input.distance || 0, // Pass distance for radius calculation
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

    // Use new fee structure: 20% Gratuity + $3 Booking Fee
    // Applies to: AS_DIRECTED_HOURLY (POINT_TO_POINT returns early and handles its own fees)
    const isNewFeeStructure = input.serviceType === 'AS_DIRECTED_HOURLY';

    const feePercentage = isNewFeeStructure
      ? GRATUITY_PERCENTAGE
      : SERVICE_CHARGE_PERCENTAGE;
    const flatFee = isNewFeeStructure ? BOOKING_FEE : ADMIN_FEE;

    const serviceCharge = this.roundToTwo(
      (subtotal + additionalStopFee) * feePercentage,
    );
    const adminFee = flatFee;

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
   * Calculate Round Trip Quote
   * Client Decision: Option 1 - Simple Double (no discounts)
   * "Calculate outbound and return as two separate one-way fares"
   */
  async calculateRoundTripQuote(
    input: PricingInput & {
      returnDate?: string;
      returnTime?: string;
      returnDistance?: number;
    },
  ): Promise<{
    outbound: PricingBreakdown;
    return: PricingBreakdown;
    combinedTotal: number;
  }> {
    // Calculate outbound leg (uses original pickup date/time)
    const outboundQuote = await this.calculateQuote(input);

    // 🆕 FIXED: Calculate return leg with different distance if provided
    // Return leg uses the RETURN date/time and RETURN distance for calculations
    const returnInput: PricingInput = {
      ...input,
      pickupDate: input.returnDate || input.pickupDate,
      pickupTime: input.returnTime || input.pickupTime,
      distance: input.returnDistance ?? input.distance, // 🆕 Use returnDistance if provided, else use outbound distance
    };
    const returnQuote = await this.calculateQuote(returnInput);

    // Simple double - no discount applied
    const combinedTotal = this.roundToTwo(
      outboundQuote.estimatedTotal + returnQuote.estimatedTotal,
    );

    return {
      outbound: outboundQuote,
      return: returnQuote,
      combinedTotal,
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
    redirect?: 'POINT_TO_POINT';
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
      const pickupValid = pickupDistance <= HOURLY_INCLUDED_RADIUS_MILES;
      const dropoffValid = dropoffDistance <= HOURLY_INCLUDED_RADIUS_MILES;

      if (!pickupValid || !dropoffValid) {
        let message = `Hourly service is only available within
${HOURLY_INCLUDED_RADIUS_MILES}-mile radius of Seattle. `;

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
          // 👇 ADD THIS LINE 👇
          redirect: 'POINT_TO_POINT', // ✅ ADD THIS!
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
   * UNIVERSAL BASIC CRATE PRICING
   * All service types use this universal tier structure (except Hourly)
   * Updated: February 7, 2026
   */
  private calculateTieredFare(
    distance: number,
    vehicleType: VehicleType,
    isPAE: boolean,
  ): TierCalculation {
    // LONG-DISTANCE OVERRIDE (65.1+ miles)
    // Bypasses all tiers, uses flat $5.00/mile from mile 1
    if (distance >= LONG_DISTANCE_THRESHOLD) {
      const longDistanceRate = LONG_DISTANCE_RATES[vehicleType];
      const subtotal = this.roundToTwo(distance * longDistanceRate);
      return {
        tier: 'TIER_LONG_DISTANCE',
        baseFare: 0,
        tier2Charge: 0,
        tier3Charge: 0,
        tier4Charge: subtotal,
        subtotal,
      };
    }

    // Get base rate (PAE override or standard)
    const baseRates = isPAE ? PAE_BASE_RATES : STANDARD_BASE_RATES;
    const baseFare = baseRates[vehicleType];

    // SHORT TRIP (0-10 miles): Base fare only
    if (distance <= 10.0) {
      return {
        tier: 'TIER_1',
        baseFare,
        tier2Charge: 0,
        tier3Charge: 0,
        tier4Charge: 0,
        subtotal: baseFare,
      };
    }

    // INCREMENTAL STAIRCASE (10.1-65.0 miles)
    let totalMileageCharge = 0;
    const tierCharges: number[] = []; // For breakdown

    for (const tier of MILEAGE_TIERS) {
      if (distance < tier.startMile) {
        break; // Haven't reached this tier yet
      }

      // Calculate miles in this tier
      const milesInTier = Math.min(distance, tier.endMile) - tier.startMile + 1;

      if (milesInTier > 0) {
        const tierCharge = this.roundToTwo(milesInTier * tier.rate);
        totalMileageCharge += tierCharge;
        tierCharges.push(tierCharge);
      } else {
        tierCharges.push(0);
      }
    }

    const subtotal = this.roundToTwo(baseFare + totalMileageCharge);

    // Determine which tier we ended in
    let tier = 'TIER_1';
    if (distance > 45.1) tier = 'TIER_5';
    else if (distance > 30.1) tier = 'TIER_4';
    else if (distance > 20.1) tier = 'TIER_3';
    else if (distance > 10.0) tier = 'TIER_2';

    return {
      tier,
      baseFare,
      tier2Charge: tierCharges[0] || 0, // Miles 11-20
      tier3Charge: tierCharges[1] || 0, // Miles 21-30
      tier4Charge: tierCharges[2] || 0, // Miles 31-45
      tier5Charge: tierCharges[3] || 0, // Miles 46-65 (new field)
      subtotal,
    };
  }

  /**
   * ROUTINE POINT-TO-POINT PRICING
   * Separate from airport/cruise - for work, doctors, errands
   * Uses ROUTINE rates and tiers (Client Update 1 - Feb 7, 2026)
   */
  private async calculateRoutinePointToPointFare(
    pickupLocation: string,
    dropoffLocation: string,
    vehicleType: VehicleType,
    distanceMiles: number,
    pickupDate: string,
    pickupTime: string,
    addOns: {
      meetAndGreet?: boolean;
      childSeatRearFacing?: number;
      childSeatForwardFacing?: number;
      boosterSeat?: number;
      petTransport?: boolean;
    },
    stops: { address: string; stopOrder: number }[] = [],
    waitTimeMinutes: number = 0,
  ): Promise<PricingBreakdown> {
    // Calculate add-on fees
    const meetAndGreetFee = addOns.meetAndGreet ? MEET_AND_GREET_FEE : 0;
    const childSeatFees = this.calculateChildSeatFees(
      addOns.childSeatRearFacing,
      addOns.childSeatForwardFacing,
    );
    const boosterSeatFee = (addOns.boosterSeat || 0) * BOOSTER_SEAT_FEE;

    // Calculate additional stop fees
    const additionalStops = stops?.length || 0;
    const additionalStopFee = this.roundToTwo(
      additionalStops * ADDITIONAL_STOP_FEE,
    );

    // Calculate surcharges
    const afterHoursSurcharge = this.calculateAfterHoursSurcharge(pickupTime);
    const holidaySurcharge = this.calculateHolidaySurcharge(pickupDate);

    // LONG-DISTANCE OVERRIDE (65.1+ miles)
    if (distanceMiles >= LONG_DISTANCE_THRESHOLD) {
      const longDistanceRate = LONG_DISTANCE_RATES[vehicleType]; // ✅ Get vehicle-specific rate
      const baseFare = this.roundToTwo(distanceMiles * longDistanceRate);
      // Calculate dispatch fee
      const { dispatchFee, distanceFromHQ, isBeyondFreeZone } =
        await this.distanceService.calculateDispatchFee(pickupLocation);

      // Calculate wait time fee
      const { waitTimeFee, billableMinutes, graceMinutes } =
        this.calculateWaitTimeFee(vehicleType, waitTimeMinutes);

      const fareSubtotal = this.roundToTwo(
        baseFare +
          dispatchFee +
          waitTimeFee +
          meetAndGreetFee +
          childSeatFees +
          boosterSeatFee +
          additionalStopFee,
      );

      const serviceCharge = this.roundToTwo(fareSubtotal * GRATUITY_PERCENTAGE);
      const adminFee = BOOKING_FEE;
      const estimatedTotal = this.roundToTwo(
        fareSubtotal +
          serviceCharge +
          adminFee +
          afterHoursSurcharge +
          holidaySurcharge,
      );

      return {
        baseFare,
        tierApplied: 'TIER_LONG_DISTANCE',
        distanceMiles,
        serviceCharge,
        adminFee,
        bookingAdminFee: adminFee,
        afterHoursSurcharge,
        holidaySurcharge,
        meetAndGreetFee,
        childSeatFees,
        boosterSeatFee,
        additionalStops,
        additionalStopFee,
        dispatchFee,
        distanceFromHQ,
        isBeyondFreeZone,
        waitTimeFee,
        waitTimeMinutes,
        billableWaitMinutes: billableMinutes,
        waitTimeGraceMinutes: graceMinutes,
        waitTimePerMinuteRate: WAIT_TIME_PER_MINUTE[vehicleType],
        subtotal: fareSubtotal,
        estimatedTotal,
        vehicleType,
        serviceType: 'POINT_TO_POINT',
        rateType: 'ROUTINE_P2P',
      };
    }

    // Check for PAE override using existing isPAEAirport method
    const isPaeTrip = this.isPAEAirport(
      undefined, // No explicit airport code for POINT_TO_POINT
      pickupLocation,
      dropoffLocation,
    );

    const baseFare = isPaeTrip
      ? PAE_BASE_RATES[vehicleType]
      : STANDARD_BASE_RATES[vehicleType];

    // SHORT TRIP (0-10 miles): Base fare only
    if (distanceMiles <= 10.0) {
      // Calculate dispatch fee
      const { dispatchFee, distanceFromHQ, isBeyondFreeZone } =
        await this.distanceService.calculateDispatchFee(pickupLocation);

      // Calculate wait time fee
      const { waitTimeFee, billableMinutes, graceMinutes } =
        this.calculateWaitTimeFee(vehicleType, waitTimeMinutes);

      const fareSubtotal = this.roundToTwo(
        baseFare +
          dispatchFee +
          waitTimeFee +
          meetAndGreetFee +
          childSeatFees +
          boosterSeatFee +
          additionalStopFee,
      );

      const serviceCharge = this.roundToTwo(fareSubtotal * GRATUITY_PERCENTAGE);
      const adminFee = BOOKING_FEE;
      const estimatedTotal = this.roundToTwo(
        fareSubtotal +
          serviceCharge +
          adminFee +
          afterHoursSurcharge +
          holidaySurcharge,
      );

      return {
        baseFare,
        tierApplied: 'TIER_1',
        distanceMiles,
        serviceCharge,
        adminFee,
        bookingAdminFee: adminFee,
        afterHoursSurcharge,
        holidaySurcharge,
        meetAndGreetFee,
        childSeatFees,
        boosterSeatFee,
        additionalStops,
        additionalStopFee,
        dispatchFee,
        distanceFromHQ,
        isBeyondFreeZone,
        waitTimeFee,
        waitTimeMinutes,
        billableWaitMinutes: billableMinutes,
        waitTimeGraceMinutes: graceMinutes,
        waitTimePerMinuteRate: WAIT_TIME_PER_MINUTE[vehicleType],
        subtotal: fareSubtotal,
        estimatedTotal,
        vehicleType,
        serviceType: 'POINT_TO_POINT',
        rateType: 'ROUTINE_P2P',
      };
    }

    // INCREMENTAL STAIRCASE (10.1-65.0 miles)
    let totalMileageCharge = 0;
    const tierCharges: number[] = [];

    for (const tier of ROUTINE_MILEAGE_TIERS) {
      if (distanceMiles < tier.startMile) {
        break;
      }

      const milesInTier =
        Math.min(distanceMiles, tier.endMile) - tier.startMile + 1;

      if (milesInTier > 0) {
        const tierCharge = this.roundToTwo(milesInTier * tier.rate);
        totalMileageCharge += tierCharge;
        tierCharges.push(tierCharge);
      } else {
        tierCharges.push(0);
      }
    }

    // Calculate dispatch fee
    const { dispatchFee, distanceFromHQ, isBeyondFreeZone } =
      await this.distanceService.calculateDispatchFee(pickupLocation);

    // Calculate wait time fee
    const { waitTimeFee, billableMinutes, graceMinutes } =
      this.calculateWaitTimeFee(vehicleType, waitTimeMinutes);

    const fareSubtotal = this.roundToTwo(
      baseFare +
        totalMileageCharge +
        dispatchFee +
        waitTimeFee +
        meetAndGreetFee +
        childSeatFees +
        boosterSeatFee +
        additionalStopFee,
    );

    // Determine tier
    let tierApplied = 'TIER_1';
    if (distanceMiles > 45.1) tierApplied = 'TIER_5';
    else if (distanceMiles > 30.1) tierApplied = 'TIER_4';
    else if (distanceMiles > 20.1) tierApplied = 'TIER_3';
    else if (distanceMiles > 10.0) tierApplied = 'TIER_2';

    const serviceCharge = this.roundToTwo(fareSubtotal * GRATUITY_PERCENTAGE);
    const adminFee = BOOKING_FEE;
    const estimatedTotal = this.roundToTwo(
      fareSubtotal +
        serviceCharge +
        adminFee +
        afterHoursSurcharge +
        holidaySurcharge,
    );

    return {
      baseFare,
      tierApplied,
      distanceMiles,
      serviceCharge,
      adminFee,
      bookingAdminFee: adminFee,
      afterHoursSurcharge,
      holidaySurcharge,
      meetAndGreetFee,
      childSeatFees,
      boosterSeatFee,
      additionalStops,
      additionalStopFee,
      dispatchFee,
      distanceFromHQ,
      isBeyondFreeZone,
      waitTimeFee,
      waitTimeMinutes,
      billableWaitMinutes: billableMinutes,
      waitTimeGraceMinutes: graceMinutes,
      waitTimePerMinuteRate: WAIT_TIME_PER_MINUTE[vehicleType],
      subtotal: fareSubtotal,
      estimatedTotal,
      vehicleType,
      serviceType: 'POINT_TO_POINT',
      rateType: 'ROUTINE_P2P',
    };
  }

  /**
   * SPECIAL EVENT SPLIT PRICING (NEW SERVICE TYPE)
   * Two-leg booking: Drop-off + Pick-up with Event Premium on Leg 2

   */
  calculateEventSplitQuote(
    input: PricingInput & {
      returnDate?: string;
      returnTime?: string;
      mode?: 'DROPOFF' | 'PICKUP' | 'BOTH';
    },
  ): {
    leg1?: any;
    leg2?: any;
    combinedTotal: number;
  } {
    const vehicleType = this.normalizeVehicleType(input.vehicleType);
    const mode = input.mode || 'BOTH';

    // Add-ons (shared)
    const meetAndGreetFee = input.meetAndGreet ? MEET_AND_GREET_FEE : 0;
    const childSeatFees = this.calculateChildSeatFees(
      input.childSeatRearFacing,
      input.childSeatForwardFacing,
    );
    const boosterSeatFee = (input.boosterSeat || 0) * BOOSTER_SEAT_FEE;

    // DROPOFF only — price Leg 1 (no event premium)
    if (mode === 'DROPOFF') {
      const leg1Calculation = this.calculateEventSplitLeg(
        input.distance || 0,
        vehicleType,
        false,
        input.pickupDate,
        input.pickupTime,
      );
      const leg1AfterHours = this.calculateAfterHoursSurcharge(
        input.pickupTime,
      );
      const leg1Holiday = this.calculateHolidaySurcharge(input.pickupDate);

      const subtotal = this.roundToTwo(
        leg1Calculation.subtotal + leg1AfterHours + leg1Holiday,
      );
      const gratuity = this.roundToTwo(subtotal * GRATUITY_PERCENTAGE);
      const combinedTotal = this.roundToTwo(
        subtotal +
          gratuity +
          BOOKING_FEE +
          meetAndGreetFee +
          childSeatFees +
          boosterSeatFee,
      );

      return {
        leg1: {
          ...leg1Calculation,
          afterHoursSurcharge: leg1AfterHours,
          holidaySurcharge: leg1Holiday,
        },
        combinedTotal,
      };
    }

    // PICKUP only — price Leg 2 (with event premium)
    if (mode === 'PICKUP') {
      const leg2Calculation = this.calculateEventSplitLeg(
        input.distance || 0,
        vehicleType,
        true,
        input.pickupDate,
        input.pickupTime,
      );
      const leg2AfterHours = this.calculateAfterHoursSurcharge(
        input.pickupTime,
      );
      const leg2Holiday = this.calculateHolidaySurcharge(input.pickupDate);

      const subtotal = this.roundToTwo(
        leg2Calculation.subtotal + leg2AfterHours + leg2Holiday,
      );
      const gratuity = this.roundToTwo(subtotal * GRATUITY_PERCENTAGE);
      const combinedTotal = this.roundToTwo(
        subtotal +
          gratuity +
          BOOKING_FEE +
          meetAndGreetFee +
          childSeatFees +
          boosterSeatFee,
      );

      return {
        leg2: {
          ...leg2Calculation,
          afterHoursSurcharge: leg2AfterHours,
          holidaySurcharge: leg2Holiday,
        },
        combinedTotal,
      };
    }

    // BOTH — price both legs (original behavior)
    const leg1Calculation = this.calculateEventSplitLeg(
      input.distance || 0,
      vehicleType,
      false,
      input.pickupDate,
      input.pickupTime,
    );
    const leg2Calculation = this.calculateEventSplitLeg(
      input.distance || 0,
      vehicleType,
      true,
      input.returnDate || input.pickupDate,
      input.returnTime || input.pickupTime,
    );

    const leg1AfterHours = this.calculateAfterHoursSurcharge(input.pickupTime);
    const leg1Holiday = this.calculateHolidaySurcharge(input.pickupDate);
    const leg2AfterHours = this.calculateAfterHoursSurcharge(
      input.returnTime || input.pickupTime,
    );
    const leg2Holiday = this.calculateHolidaySurcharge(
      input.returnDate || input.pickupDate,
    );

    const combinedSubtotal = this.roundToTwo(
      leg1Calculation.subtotal +
        leg2Calculation.subtotal +
        leg1AfterHours +
        leg1Holiday +
        leg2AfterHours +
        leg2Holiday,
    );

    const gratuity = this.roundToTwo(combinedSubtotal * GRATUITY_PERCENTAGE);
    const combinedTotal = this.roundToTwo(
      combinedSubtotal +
        gratuity +
        BOOKING_FEE +
        meetAndGreetFee +
        childSeatFees +
        boosterSeatFee,
    );

    return {
      leg1: {
        ...leg1Calculation,
        afterHoursSurcharge: leg1AfterHours,
        holidaySurcharge: leg1Holiday,
      },
      leg2: {
        ...leg2Calculation,
        afterHoursSurcharge: leg2AfterHours,
        holidaySurcharge: leg2Holiday,
      },
      combinedTotal,
    };
  }

  /**
   * Calculate pricing for Event Split bookings (two-leg round trip)
   * @param leg1Distance - Distance in miles for drop-off leg
   * @param leg2Distance - Distance in miles for return pickup leg
   * @param vehicleType - Type of vehicle
   * @returns Detailed pricing breakdown
   */
  calculateEventSplitPrice(
    leg1Distance: number,
    leg2Distance: number,
    vehicleType: string,
  ): {
    leg1: { baseRate: number; overage: number; total: number };
    leg2: {
      baseRate: number;
      eventPremium: number;
      overage: number;
      total: number;
    };
    subtotal: number;
    gratuity: number;
    bookingFee: number;
    grandTotal: number;
  } {
    const baseRate = EVENT_SPLIT_PRICING.BASE_RATES_15_MILES[vehicleType];
    const eventPremium = EVENT_SPLIT_PRICING.EVENT_PREMIUM[vehicleType];
    const overageRate = EVENT_SPLIT_PRICING.OVERAGE_PER_MILE[vehicleType];
    const includedMiles = EVENT_SPLIT_PRICING.INCLUDED_MILES;

    // Leg 1 Calculation (Drop-off)
    const leg1Overage = Math.max(0, leg1Distance - includedMiles);
    const leg1OverageCharge = leg1Overage * overageRate;
    const leg1Total = baseRate + leg1OverageCharge;

    // Leg 2 Calculation (Return Pickup with Event Premium)
    const leg2Overage = Math.max(0, leg2Distance - includedMiles);
    const leg2OverageCharge = leg2Overage * overageRate;
    const leg2Total = baseRate + eventPremium + leg2OverageCharge;

    const subtotal = leg1Total + leg2Total;
    const gratuity = subtotal * EVENT_SPLIT_PRICING.GRATUITY_RATE;
    const bookingFee = EVENT_SPLIT_PRICING.BOOKING_FEE;
    const grandTotal = subtotal + gratuity + bookingFee;

    return {
      leg1: {
        baseRate,
        overage: leg1OverageCharge,
        total: leg1Total,
      },
      leg2: {
        baseRate,
        eventPremium,
        overage: leg2OverageCharge,
        total: leg2Total,
      },
      subtotal,
      gratuity: Math.round(gratuity * 100) / 100,
      bookingFee,
      grandTotal: Math.round(grandTotal * 100) / 100,
    };
  }

  /**
   * Get venue details and meeting point
   */
  getVenueDetails(venueId: string) {
    return SEATTLE_VENUES.find((v) => v.id === venueId);
  }

  /*
   * Calculate a single leg of Event Split
   */
  private calculateEventSplitLeg(
    distance: number,
    vehicleType: VehicleType,
    isPickup: boolean,
    pickupDate?: string,
    pickupTime?: string,
  ): any {
    const baseRate = EVENT_SPLIT_BASE_RATES[vehicleType];

    // Calculate overage: miles beyond 15-mile base (not 30-mile radius)
    const milesOutsideRadius = Math.max(
      0,
      distance - EVENT_SPLIT_INCLUDED_RADIUS_MILES,
    );
    const overageRate = EVENT_SPLIT_OVERAGE_RATES[vehicleType];
    const mileageOverage = this.roundToTwo(milesOutsideRadius * overageRate);

    // Event premium (only for pickup leg)
    const eventPremium = isPickup ? EVENT_SPLIT_PREMIUMS[vehicleType] : 0;

    // Calculate subtotal
    const subtotal = this.roundToTwo(baseRate + eventPremium + mileageOverage);

    // Calculate surcharges
    const afterHoursSurcharge = this.calculateAfterHoursSurcharge(
      pickupTime || '',
    );
    const holidaySurcharge = this.calculateHolidaySurcharge(pickupDate || '');
    // Return the pricing breakdown
    return {
      tier: isPickup ? 'EVENT_SPLIT_PICKUP' : 'EVENT_SPLIT_DROPOFF',
      baseFare: baseRate,
      eventPremium,
      mileageOverage,
      milesOutsideRadius,
      distanceMiles: distance,
      subtotal,
      vehicleType,
      serviceType: 'SPECIAL_EVENT_SPLIT',
      rateType: 'EVENT_SPLIT',
      afterHoursSurcharge,
      holidaySurcharge,
    };
  }
  /**
   * Cruise/Leisure Fare - Now uses universal tier system
   * (No longer has special flat rate logic)
   */
  /**
   * Cruise/Pier Fare - Fixed rate pricing with pier surcharge
   */
  private calculateCruiseFare(
    vehicleType: VehicleType,
    distanceMiles: number,
    pickupDate: string,
    pickupTime: string,
    addOns: PremiumAddOns,
    pierPickup?: string, // NEW: pier ID if picking up from pier
    pierDropoff?: string, // NEW: pier ID if dropping off at pier
    isAirportInvolved?: boolean, // NEW: true if SEA is pickup or dropoff
  ): PricingBreakdown {
    console.log('🚢 calculateCruiseFare Parameters:', {
      pierPickup,
      'typeof pierPickup': typeof pierPickup,
      pierDropoff,
      'typeof pierDropoff': typeof pierDropoff,
      isAirportInvolved,
      distanceMiles,
      vehicleType,
    });
    // Recommended fix:
    const normalizedPier = pierPickup?.toUpperCase() as PierLocation;
    const isPierPickup =
      !!normalizedPier && PIER_LOCATIONS.includes(normalizedPier);

    const isPierDropoff =
      !!pierDropoff && PIER_LOCATIONS.includes(pierDropoff as PierLocation);

    // Determine which base rate to use
    let baseFare: number;
    let rateType: string;

    if (isAirportInvolved) {
      // Airport ↔ Pier route
      baseFare = AIRPORT_PIER_BASE_RATES[vehicleType];
      rateType = 'AIRPORT_PIER';
    } else if (distanceMiles <= LOCAL_PIER_MAX_DISTANCE) {
      // Local pier route (under 5 miles)
      baseFare = LOCAL_PIER_BASE_RATES[vehicleType];
      rateType = 'LOCAL_PIER';
    } else {
      // Long-distance cruise (over 5 miles, no airport)
      // Fall back to airport-pier rates
      baseFare = AIRPORT_PIER_BASE_RATES[vehicleType];
      rateType = 'CRUISE_EXTENDED';
    }

    // $25 surcharge ONLY for pickup FROM a pier
    const pierSurcharge = isPierPickup ? PIER_PICKUP_SURCHARGE : 0;

    // Add-ons
    const { meetAndGreetFee, childSeatFees, boosterSeatFee } =
      this.calculateAddOnFees(addOns);

    // Subtotal
    const subtotal = this.roundToTwo(
      baseFare +
        pierSurcharge +
        meetAndGreetFee +
        childSeatFees +
        boosterSeatFee,
    );

    // Surcharges
    const afterHoursSurcharge = this.isAfterHours(pickupTime)
      ? AFTER_HOURS_SURCHARGE
      : 0;
    const holidaySurcharge = this.isHoliday(pickupDate) ? HOLIDAY_SURCHARGE : 0;

    // Gratuity and booking fee
    const serviceCharge = this.roundToTwo(subtotal * GRATUITY_PERCENTAGE);
    const adminFee = BOOKING_FEE;

    // Final total
    const estimatedTotal = this.roundToTwo(
      subtotal +
        afterHoursSurcharge +
        holidaySurcharge +
        serviceCharge +
        adminFee,
    );

    return {
      baseFare,
      tierApplied: rateType,
      distanceMiles,
      serviceCharge,
      adminFee,
      bookingAdminFee: adminFee,
      afterHoursSurcharge,
      holidaySurcharge,
      meetAndGreetFee,
      childSeatFees,
      boosterSeatFee,
      subtotal,
      estimatedTotal,
      vehicleType,
      serviceType: 'CRUISE_LEISURE',
      rateType,
      // Pier-specific fields
      pierSurcharge,
      isPierPickup,
      pierLocation: pierPickup || pierDropoff || undefined,
    };
  }

  /**
   * Special Events - 20% premium on universal tiered fare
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
      tier3Charge: baseFareResult.tier3Charge,
      tier4Charge: (baseFareResult.tier4Charge || 0) + premium, // Add premium to tier4
      tier5Charge: baseFareResult.tier5Charge,
      subtotal,
    };
  }

  /**
   * Hourly (As-Directed) Fare
   * Updated: 30-mile radius system (Client Update 2 - Feb 7, 2026)
   * Miles INSIDE 30-mile radius: Included in hourly rate
   * Miles OUTSIDE 30-mile radius: $4.00/mile overage
   */
  private calculateHourlyFare(
    hours: number,
    vehicleType: VehicleType,
    distance: number = 0, // Distance from downtown to destination
  ): TierCalculation {
    const effectiveHours = Math.max(hours, MINIMUM_HOURS);
    const hourlyRate = HOURLY_RATES[vehicleType];
    const baseHourlyTotal = this.roundToTwo(effectiveHours * hourlyRate);

    // Calculate overage: miles beyond 30-mile radius
    const milesOutsideRadius = Math.max(
      0,
      distance - HOURLY_INCLUDED_RADIUS_MILES,
    );
    const mileageOverage = this.roundToTwo(
      milesOutsideRadius * HOURLY_OVERAGE_RATE,
    );

    const subtotal = this.roundToTwo(baseHourlyTotal + mileageOverage);

    return {
      tier: 'HOURLY',
      baseFare: baseHourlyTotal,
      tier2Charge: 0,
      tier3Charge: 0,
      mileageOverage, // NEW field for overage charge
      milesOutsideRadius, // NEW field for tracking
      subtotal,
    };
  }

  /**
   * Calculate add-on fees (meet & greet, child seats, pet transport)
   */
  private calculateAddOnFees(addOns: PremiumAddOns): {
    meetAndGreetFee: number;
    childSeatFees: number;
    boosterSeatFee: number;
    petTransportFee: number;
  } {
    const meetAndGreetFee = addOns.meetAndGreet ? MEET_AND_GREET_FEE : 0;

    const childSeatFees =
      (addOns.childSeatRearFacing || 0) * CHILD_SEAT_FEE +
      (addOns.childSeatForwardFacing || 0) * CHILD_SEAT_FEE;

    const boosterSeatFee = (addOns.boosterSeat || 0) * BOOSTER_SEAT_FEE;

    const petTransportFee = addOns.petTransport ? 25 : 0; // $25 for pet transport

    return {
      meetAndGreetFee,
      childSeatFees,
      boosterSeatFee,
      petTransportFee,
    };
  }

  private async calculateFBOFare(
    pickupLocation: string,
    vehicleType: VehicleType,
    distanceMiles: number,
    pickupDate: string,
    pickupTime: string,
    addOns: {
      meetAndGreet?: boolean;
      childSeatRearFacing?: number;
      childSeatForwardFacing?: number;
      boosterSeat?: number;
      petTransport?: boolean;
    },
  ): Promise<PricingBreakdown> {
    // Calculate dispatch fee with fallback if Google Maps fails
    let distanceFromHQ = 0;
    let dispatchFee = 0;
    let isBeyondFreeZone = false;

    try {
      const dispatchResult =
        await this.distanceService.calculateDispatchFee(pickupLocation);
      distanceFromHQ = dispatchResult.distanceFromHQ;
      dispatchFee = dispatchResult.dispatchFee;
      isBeyondFreeZone = dispatchResult.isBeyondFreeZone;
    } catch (error) {
      this.logger.warn(
        `Failed to calculate dispatch fee for ${pickupLocation}: ${error.message}. Using fallback values.`,
      );
      // Fallback: Assume within free zone (no dispatch fee)
      distanceFromHQ = 0;
      dispatchFee = 0;
      isBeyondFreeZone = false;
    }
    // 1. FBO Base Rate (includes first 15 miles)
    const baseFare = FBO_BASE_RATES[vehicleType];

    // 2. Calculate overage miles
    const overageMiles = Math.max(0, distanceMiles - FBO_INCLUDED_MILES);
    const overageCost = this.roundToTwo(overageMiles * FBO_PER_MILE_RATE);

    // 3. Add-ons (child seats, meet & greet, etc.)
    const meetAndGreetFee = addOns.meetAndGreet ? MEET_AND_GREET_FEE : 0;
    const childSeatFees = this.calculateChildSeatFees(
      addOns.childSeatRearFacing,
      addOns.childSeatForwardFacing,
    );
    const boosterSeatFee = (addOns.boosterSeat || 0) * BOOSTER_SEAT_FEE;

    // 4. Subtotal (includes dispatch fee)
    const subtotal = this.roundToTwo(
      baseFare +
        overageCost +
        dispatchFee +
        meetAndGreetFee +
        childSeatFees +
        boosterSeatFee,
    );

    // 5. Surcharges (after-hours, holidays)
    const afterHoursSurcharge = this.calculateAfterHoursSurcharge(pickupTime);
    const holidaySurcharge = this.calculateHolidaySurcharge(pickupDate);

    // 6. Gratuity and Booking Fee (20% on subtotal which includes dispatch fee)
    const serviceCharge = this.roundToTwo(subtotal * GRATUITY_PERCENTAGE);
    const adminFee = BOOKING_FEE; // $3.00

    // 7. Final Total
    const estimatedTotal = this.roundToTwo(
      subtotal +
        afterHoursSurcharge +
        holidaySurcharge +
        serviceCharge +
        adminFee,
    );

    return {
      baseFare: this.roundToTwo(baseFare),
      tierApplied: 'FBO_PREMIUM',
      distanceMiles,
      overageMiles: this.roundToTwo(overageMiles),
      overageCost,
      dispatchFee: this.roundToTwo(dispatchFee),
      distanceFromHQ: this.roundToTwo(distanceFromHQ),
      isBeyondFreeZone,

      serviceCharge,
      adminFee: adminFee,
      bookingAdminFee: adminFee,
      afterHoursSurcharge,
      holidaySurcharge,
      meetAndGreetFee,
      childSeatFees,
      boosterSeatFee,
      subtotal,
      estimatedTotal,
      vehicleType,
      serviceType: 'AIRPORT_TRANSFER',
      rateType: 'FBO_PREMIUM',
    };
  }

  /**
   * Check if pickup time is after hours (before 5 AM or after 10 PM)
   */
  private isAfterHours(pickupTime: string): boolean {
    const hour = parseInt(pickupTime.split(':')[0], 10);
    return hour >= LATE_NIGHT_START && hour < LATE_NIGHT_END;
  }

  /**
   * Check if pickup date is a holiday
   */
  private isHoliday(pickupDate: string): boolean {
    const date = new Date(pickupDate);
    const monthDay = `${date.getMonth() + 1}-${date.getDate()}`;
    return HOLIDAYS.includes(monthDay);
  }

  /**
   * After-Hours Surcharge (12 AM - 4 AM)
   */
  private calculateAfterHoursSurcharge(pickupTime: string): number {
    return this.isAfterHours(pickupTime) ? AFTER_HOURS_SURCHARGE : 0;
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
   * Calculate wait time fee (applied after 15-minute grace period)
   */
  private calculateWaitTimeFee(
    vehicleType: VehicleType,
    waitTimeMinutes: number,
  ): { waitTimeFee: number; billableMinutes: number; graceMinutes: number } {
    const graceMinutes = WAIT_TIME_GRACE_MINUTES;
    const billableMinutes = Math.max(0, waitTimeMinutes - graceMinutes);
    const perMinuteRate = WAIT_TIME_PER_MINUTE[vehicleType];
    const waitTimeFee = this.roundToTwo(billableMinutes * perMinuteRate);

    return {
      waitTimeFee,
      billableMinutes,
      graceMinutes,
    };
  }

  /**
   * Round to 2 decimal places
   */
  private roundToTwo(num: number): number {
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  /**
   * Get all pricing constants (for admin dashboard)
   * Updated for Universal Basic Crate System
   */
  getPricingConstants() {
    return {
      // Universal Basic Crate System
      mileageTiers: MILEAGE_TIERS,
      longDistanceThreshold: LONG_DISTANCE_THRESHOLD,
      longDistanceRates: LONG_DISTANCE_RATES,

      // Base rates
      standardBaseRates: STANDARD_BASE_RATES,
      paeBaseRates: PAE_BASE_RATES,

      // Service-specific rates
      hourlyRates: HOURLY_RATES,
      cruiseFlatRates: CRUISE_FLAT_RATES,

      // Fees and surcharges
      fees: {
        adminFee: ADMIN_FEE,
        serviceChargePercentage: SERVICE_CHARGE_PERCENTAGE,
        afterHoursSurcharge: AFTER_HOURS_SURCHARGE,
        holidaySurcharge: HOLIDAY_SURCHARGE,
        meetAndGreetFee: MEET_AND_GREET_FEE,
        childSeatFee: CHILD_SEAT_FEE,
        boosterSeatFee: BOOSTER_SEAT_FEE,
        additionalStopFee: ADDITIONAL_STOP_FEE,
      },

      // Other settings
      specialEventsPremium: SPECIAL_EVENTS_PREMIUM,
      minimumHours: MINIMUM_HOURS,
      holidays: HOLIDAYS,
    };
  }
}
