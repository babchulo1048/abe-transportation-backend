import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { PricingService } from '../pricing/pricing.service';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { AssignDriverDto } from './dto/assign-driver.dto';
import { CreateBookingRequestDto } from './dto/create-booking-request.dto';
import {
  UserRole,
  BookingStatus,
  DriverStatus,
  VehicleStatus,
  ServiceType,
} from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentsService } from '../payments/payments.service';
import {
  VEHICLE_PASSENGER_CAPACITY,
  VEHICLE_LUGGAGE_CAPACITY,
  MAX_LUGGAGE_LIMIT,
  MAX_PASSENGER_LIMIT,
  CAPACITY_ERROR_MESSAGES,
  validateCapacity,
  getVehicleDisplayName,
} from '../common/constants/vehicle-capacity.constants';
import { DistanceService } from '../pricing/distance.service';
import { Booking } from '@prisma/client';
import {
  FBO_PREMIUM_AIRPORTS,
  PAE_AIRPORTS,
} from '../pricing/constants/pricing.constants';
import { CreateEventSplitBookingDto } from './dto/create-event-split-booking.dto';
import { EVENT_SPLIT_PRICING } from '../pricing/constants/pricing.constants';
import { FlightTrackingService } from '../flight-tracking/flight-tracking.service';
import { SmsService } from '../notifications/sms/sms.service';
import { FlightStatus } from '../flight-tracking/flight-tracking.service';

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private prisma: PrismaService,
    private pricingService: PricingService,
    private distanceService: DistanceService,
    private notificationsService: NotificationsService,
    private readonly flightTrackingService: FlightTrackingService,
    private readonly smsService: SmsService,
    @Inject(forwardRef(() => PaymentsService))
    private paymentsService: PaymentsService,
  ) {}

  private async isLongDistanceBooking(
    pickupLocation: string,
  ): Promise<boolean> {
    // Check if pickup is >30 miles from HQ (98101)
    const distanceFromHQ =
      await this.distanceService.getDistanceFromHQ(pickupLocation);
    return distanceFromHQ > 30;
  }

  async createBookingRequest(createBookingDto: CreateBookingRequestDto) {
    // 1. Calculate pricing breakdown
    let pricingBreakdown: any;

    // Handle Event Split separately (different response structure)
    if (
      createBookingDto.serviceType === 'SPECIAL_EVENT_SPLIT' &&
      createBookingDto.returnDate &&
      createBookingDto.returnTime
    ) {
      const eventSplitQuote = this.pricingService.calculateEventSplitQuote({
        serviceType: createBookingDto.serviceType,
        vehicleType: createBookingDto.vehicleType || 'SEDAN',
        distance: createBookingDto.distance || 10,
        pickupDate: createBookingDto.pickupDate,
        pickupTime: createBookingDto.pickupTime,
        returnDate: createBookingDto.returnDate,
        returnTime: createBookingDto.returnTime,
        meetAndGreet: createBookingDto.meetAndGreet,
        childSeatRearFacing: createBookingDto.childSeatRearFacing,
        childSeatForwardFacing: createBookingDto.childSeatForwardFacing,
        boosterSeat: createBookingDto.boosterSeat,
      });

      // Convert Event Split response to PricingBreakdown format
      pricingBreakdown = {
        baseFare: eventSplitQuote.leg1.baseFare + eventSplitQuote.leg2.baseFare,
        tierApplied: 'EVENT_SPLIT',
        distanceMiles: createBookingDto.distance || 0,
        serviceCharge: eventSplitQuote.combinedTotal * 0.2,
        adminFee: 3.0,
        bookingAdminFee: 3.0,
        afterHoursSurcharge:
          (eventSplitQuote.leg1.afterHoursSurcharge || 0) +
          (eventSplitQuote.leg2.afterHoursSurcharge || 0),
        holidaySurcharge:
          (eventSplitQuote.leg1.holidaySurcharge || 0) +
          (eventSplitQuote.leg2.holidaySurcharge || 0),
        meetAndGreetFee: createBookingDto.meetAndGreet ? 25.0 : 0,
        childSeatFees:
          ((createBookingDto.childSeatRearFacing || 0) +
            (createBookingDto.childSeatForwardFacing || 0)) *
          20.0,
        boosterSeatFee: (createBookingDto.boosterSeat || 0) * 10.0,
        subtotal: eventSplitQuote.combinedTotal,
        estimatedTotal: eventSplitQuote.combinedTotal,
        vehicleType: createBookingDto.vehicleType || 'SEDAN',
        serviceType: createBookingDto.serviceType,
        rateType: 'EVENT_SPLIT',
        secondaryEmail: createBookingDto.secondaryEmail,
        passengerCountryCode: createBookingDto.countryCode || '+1',
        passengerWhatsapp: createBookingDto.whatsappEnabled || false,
      };
    } else {
      // Regular service types
      pricingBreakdown = await this.pricingService.calculateQuote({
        serviceType: createBookingDto.serviceType,
        vehicleType: createBookingDto.vehicleType || 'SEDAN',
        distance: createBookingDto.distance || 10,
        pickupDate: createBookingDto.pickupDate,
        pickupTime: createBookingDto.pickupTime,
        airportCode: createBookingDto.airportCode,
        meetAndGreet: createBookingDto.meetAndGreet,
        childSeatRearFacing: createBookingDto.childSeatRearFacing,
        childSeatForwardFacing: createBookingDto.childSeatForwardFacing,
        boosterSeat: createBookingDto.boosterSeat,
        petTransport: createBookingDto.petTransport,
        hours: createBookingDto.hours,
        stops: createBookingDto.stops,
        pickupLocation: createBookingDto.pickupLocation,
        dropoffLocation: createBookingDto.dropoffLocation,
        pierPickup: createBookingDto.pierPickup,
        pierDropoff: createBookingDto.pierDropoff,
        returnDistance: createBookingDto.returnDistance,
      });
    }

    // 2. Validate vehicle restrictions
    const hasChildSeats =
      (createBookingDto.childSeatRearFacing || 0) > 0 ||
      (createBookingDto.childSeatForwardFacing || 0) > 0 ||
      (createBookingDto.boosterSeat || 0) > 0;

    // Validate total child seats — Sedan: max 2 (Booster only), SUV/Van: max 3
    const totalChildSeats =
      (createBookingDto.childSeatRearFacing || 0) +
      (createBookingDto.childSeatForwardFacing || 0) +
      (createBookingDto.boosterSeat || 0);

    const isSedan = createBookingDto.vehicleType === 'SEDAN';
    const maxChildSeats = isSedan ? 2 : 3;

    if (totalChildSeats > maxChildSeats) {
      throw new BadRequestException(
        `Maximum ${maxChildSeats} child safety seats allowed for ${isSedan ? 'Executive Sedan' : 'this vehicle'}. Please adjust your selection.`,
      );
    }

    // Sedan: only booster seats allowed
    if (
      isSedan &&
      ((createBookingDto.childSeatRearFacing || 0) > 0 ||
        (createBookingDto.childSeatForwardFacing || 0) > 0)
    ) {
      throw new BadRequestException(
        'Executive Sedan only supports Booster Seats. Rear-Facing and Forward-Facing seats require SUV or Van.',
      );
    }

    const hasPets = createBookingDto.petTransport === true;

    if (hasPets && createBookingDto.vehicleType === 'SEDAN') {
      throw new BadRequestException(
        'Pet transport requires SUV or Van vehicle type',
      );
    }

    this.validateVehicleCapacity(
      createBookingDto.vehicleType || 'SEDAN',
      createBookingDto.passengerCount,
      createBookingDto.luggageCount,
    );

    // Validate hourly bookings are within 20-mile radius
    if (createBookingDto.serviceType === 'AS_DIRECTED_HOURLY') {
      const validation = await this.pricingService.validateHourlyBookingRadius(
        createBookingDto.pickupLocation,
        createBookingDto.dropoffLocation,
      );

      if (!validation.valid) {
        throw new BadRequestException(validation.message);
      }
    }

    // ✅ CORRECT - check if FBO airport code
    const isFBOBooking =
      createBookingDto.airportCode &&
      (FBO_PREMIUM_AIRPORTS.includes(createBookingDto.airportCode) ||
        PAE_AIRPORTS.includes(createBookingDto.airportCode));

    // Call the helper function to check distance
    const isLongDistance = await this.isLongDistanceBooking(
      createBookingDto.pickupLocation,
    );

    let status: BookingStatus = BookingStatus.PENDING_REVIEW; // ✅ Can be anyBookingStatus;

    if (isFBOBooking || isLongDistance) {
      status = BookingStatus.PENDING_ADMIN_APPROVAL;
    }
    // 3. Create booking with PENDING_REVIEW status
    const booking = await this.prisma.booking.create({
      data: {
        confirmationId: await this.generateConfirmationId(),
        passengerName: `${createBookingDto.firstName} ${createBookingDto.lastName}`,
        passengerPhone: createBookingDto.phone,
        passengerEmail: createBookingDto.email,
        secondaryEmail: createBookingDto.secondaryEmail, // ✅ CC email
        passengerCountryCode: createBookingDto.countryCode || '+1', // ✅ Country code
        passengerWhatsapp: createBookingDto.whatsappEnabled || false, // ✅ WhatsApp
        pickupAddress: createBookingDto.pickupLocation,
        dropoffAddress: createBookingDto.dropoffLocation,
        pickupDateTime: new Date(
          `${createBookingDto.pickupDate}T${createBookingDto.pickupTime}:00`,
        ),
        ...(createBookingDto.serviceType === 'SPECIAL_EVENT_SPLIT' &&
        createBookingDto.returnDate &&
        createBookingDto.returnTime
          ? {
              returnDateTime: new Date(
                `${createBookingDto.returnDate}T${createBookingDto.returnTime}:00`,
              ),
            }
          : {}),

        serviceType: createBookingDto.serviceType as ServiceType,
        vehicleType: createBookingDto.vehicleType || 'SEDAN', // Save vehicle type
        bookingStatus: status,
        baseFare: pricingBreakdown.baseFare,
        bookingAdminFee: pricingBreakdown.bookingAdminFee,
        serviceCharge: pricingBreakdown.serviceCharge,
        afterHoursSurcharge: pricingBreakdown.afterHoursSurcharge,
        holidaySurcharge: pricingBreakdown.holidaySurcharge,
        estimatedTotal: pricingBreakdown.estimatedTotal,
        meetAndGreet: createBookingDto.meetAndGreet || false,
        childSeatRearFacing: createBookingDto.childSeatRearFacing || 0,
        childSeatForwardFacing: createBookingDto.childSeatForwardFacing || 0,
        boosterSeat: createBookingDto.boosterSeat || 0,
        petTransport: createBookingDto.petTransport || false,
        specialInstructions: createBookingDto.specialInstructions,
        airportType: createBookingDto.airportType,
        fboTerminal: createBookingDto.fboTerminal,

        airportCode: createBookingDto.airportCode,

        tripDirection: createBookingDto.tripDirection,

        passengerCount: createBookingDto.passengerCount,
        luggageCount: createBookingDto.luggageCount,

        // Commercial flight fields
        airlineCode: createBookingDto.airlineCode,
        flightNumber: createBookingDto.flightNumber,
        hasGlobalEntry: createBookingDto.hasGlobalEntry || false,
        carryOnOnly: createBookingDto.carryOnOnly || false,

        waitTimeMinutes: pricingBreakdown.waitTimeMinutes || 0,
        waitTimeFee: pricingBreakdown.waitTimeFee || 0,

        // Private aviation fields
        tailNumber: createBookingDto.tailNumber,
        meetAndGreetPlaneside: createBookingDto.meetAndGreetPlaneside || false,
        pilotContact: createBookingDto.pilotContact,
        // Pier/Cruise fields
        pierPickup: createBookingDto.pierPickup,
        pierDropoff: createBookingDto.pierDropoff,
        pierSurcharge: pricingBreakdown.pierSurcharge || 0,
        ...(createBookingDto.userId ? { userId: createBookingDto.userId } : {}),
        // Multi-stop
        additionalStopFee: pricingBreakdown.additionalStopFee || 0,
        stops: createBookingDto.stops?.length
          ? {
              create: createBookingDto.stops.map((stop) => ({
                address: stop.address,
                stopOrder: stop.stopOrder,
              })),
            }
          : undefined,
      },
      include: {
        stops: true, // Include stops in response
      },
    });

    // ============================================================
    // ROUND TRIP LOGIC: Create return booking if round trip
    // ============================================================
    if (
      createBookingDto.isRoundTrip &&
      createBookingDto.returnDate &&
      createBookingDto.returnTime
    ) {
      // 🆕 VALIDATION: Return date must be after outbound date
      const outboundDateTime = new Date(
        `${createBookingDto.pickupDate}T${createBookingDto.pickupTime}:00`,
      );
      const returnDateTime = new Date(
        `${createBookingDto.returnDate}T${createBookingDto.returnTime}:00`,
      );

      if (returnDateTime <= outboundDateTime) {
        throw new BadRequestException(
          'Return date/time must be after outbound date/time',
        );
      }

      this.logger.log(
        `Creating return booking for round trip (outbound: ${booking.confirmationId})`,
      );

      // Calculate return pricing (same distance, reversed route)
      const returnPricing = await this.pricingService.calculateQuote({
        serviceType: createBookingDto.serviceType,
        vehicleType: createBookingDto.vehicleType || 'SEDAN',
        distance:
          createBookingDto.returnDistance ||
          createBookingDto.distance ||
          Number(booking.distanceMiles) ||
          0,
        pickupDate: createBookingDto.returnDate,
        pickupTime: createBookingDto.returnTime,
        airportCode: createBookingDto.airportCode,
        pickupLocation:
          createBookingDto.returnPickupLocation ||
          createBookingDto.dropoffLocation,
        dropoffLocation:
          createBookingDto.returnDropoffLocation ||
          createBookingDto.pickupLocation,
        meetAndGreet: createBookingDto.meetAndGreet,
        childSeatRearFacing: createBookingDto.childSeatRearFacing,
        childSeatForwardFacing: createBookingDto.childSeatForwardFacing,
        boosterSeat: createBookingDto.boosterSeat,
        petTransport: createBookingDto.petTransport,
        stops: createBookingDto.stops,
        returnDistance: createBookingDto.returnDistance,
      });

      // Create return booking with reversed addresses
      const returnBooking = await this.prisma.booking.create({
        data: {
          confirmationId: await this.generateConfirmationId(),
          passengerName: `${createBookingDto.firstName} ${createBookingDto.lastName}`,
          passengerPhone: createBookingDto.phone,
          passengerEmail: createBookingDto.email,
          ...(createBookingDto.userId
            ? { userId: createBookingDto.userId }
            : {}),

          // REVERSED: dropoff becomes pickup, pickup becomes dropoff
          // ✅ CORRECT: Use specific return addresses if provided, otherwise reverse
          pickupAddress:
            createBookingDto.returnPickupLocation ||
            createBookingDto.dropoffLocation,
          dropoffAddress:
            createBookingDto.returnDropoffLocation ||
            createBookingDto.pickupLocation,
          pickupDateTime: returnDateTime,

          // ✅ Return trip specific FBO and Meet & Greet
          fboTerminal:
            createBookingDto.returnFboTerminal || createBookingDto.fboTerminal,
          meetAndGreetPlaneside:
            createBookingDto.returnMeetAndGreet ??
            createBookingDto.meetAndGreetPlaneside ??
            false,
          serviceType: createBookingDto.serviceType as ServiceType,
          vehicleType: createBookingDto.vehicleType || 'SEDAN',
          passengerCount: createBookingDto.passengerCount,
          luggageCount: createBookingDto.luggageCount,
          specialInstructions: createBookingDto.specialInstructions
            ? `[RETURN LEG] ${createBookingDto.specialInstructions}`
            : '[RETURN LEG]',

          // Pricing (same tier calculation, may differ on surcharges)
          bookingStatus: status,
          baseFare: returnPricing.baseFare,
          serviceCharge: returnPricing.serviceCharge,
          bookingAdminFee: returnPricing.bookingAdminFee,
          afterHoursSurcharge: returnPricing.afterHoursSurcharge,
          holidaySurcharge: returnPricing.holidaySurcharge,
          estimatedTotal: returnPricing.estimatedTotal,
          distanceMiles: createBookingDto.distance || 0,

          // Premium upgrades (same as outbound)
          meetAndGreet: createBookingDto.meetAndGreet || false,
          childSeatRearFacing: createBookingDto.childSeatRearFacing || 0,
          childSeatForwardFacing: createBookingDto.childSeatForwardFacing || 0,
          boosterSeat: createBookingDto.boosterSeat || 0,
          petTransport: createBookingDto.petTransport || false,

          // Airport info (same)
          // airportCode: createBookingDto.airportCode,
          // airportType: createBookingDto.airportType,
          // flightNumber: createBookingDto.flightNumber,
          // airlineCode: createBookingDto.airlineCode,
          // tailNumber: createBookingDto.tailNumber,
          // pilotContact: createBookingDto.pilotContact,
          // hasGlobalEntry: createBookingDto.hasGlobalEntry || false,
          // carryOnOnly: createBookingDto.carryOnOnly || false,
          // Airport info - Use return-specific fields if provided, otherwise fall back to outbound
          airportCode: createBookingDto.airportCode,
          airportType: createBookingDto.airportType,

          // 🆕 FIXED: Use return flight details if provided, otherwise use outbound
          flightNumber:
            createBookingDto.returnFlightNumber ||
            createBookingDto.flightNumber,
          airlineCode:
            createBookingDto.returnAirlineCode || createBookingDto.airlineCode,
          hasGlobalEntry:
            createBookingDto.returnHasGlobalEntry ??
            createBookingDto.hasGlobalEntry ??
            false,

          // Private aviation fields
          tailNumber: createBookingDto.tailNumber,
          pilotContact: createBookingDto.pilotContact,
          carryOnOnly: createBookingDto.carryOnOnly || false,

          // Multi-stop
          additionalStopFee: returnPricing.additionalStopFee || 0,
          stops: createBookingDto.stops?.length
            ? {
                create: createBookingDto.stops.map((stop) => ({
                  address: stop.address,
                  stopOrder: stop.stopOrder,
                })),
              }
            : undefined,

          // Round trip linking
          isRoundTrip: true,
          linkedBookingId: booking.id,
          tripLeg: 'RETURN',
        },
        include: {
          stops: true,
        },
      });

      // Update outbound booking with round trip info
      await this.prisma.booking.update({
        where: { id: booking.id },
        data: {
          isRoundTrip: true,
          linkedBookingId: returnBooking.id,
          tripLeg: 'OUTBOUND',
        },
      });

      this.logger.log(
        `Round trip created: Outbound ${booking.confirmationId}, Return ${returnBooking.confirmationId}`,
      );

      // 🆕 ADD THIS: Update special instructions with round-trip details for Square notes
      const outboundFlightInfo = booking.flightNumber
        ? ` | Flight: ${booking.flightNumber}`
        : '';
      const returnFlightInfo = returnBooking.flightNumber
        ? ` | Flight: ${returnBooking.flightNumber}`
        : '';

      await this.prisma.booking.update({
        where: { id: booking.id },
        data: {
          specialInstructions: `[Round-Trip - Leg 1/2]\nOUTBOUND: ${booking.pickupAddress} → ${booking.dropoffAddress}${outboundFlightInfo}\nRETURN: ${returnBooking.pickupAddress} → ${returnBooking.dropoffAddress}${returnFlightInfo}`,
        },
      });

      await this.prisma.booking.update({
        where: { id: returnBooking.id },
        data: {
          specialInstructions: `[Round-Trip - Leg 2/2]\nOUTBOUND: ${booking.pickupAddress} → ${booking.dropoffAddress}${outboundFlightInfo}\nRETURN: ${returnBooking.pickupAddress} → ${returnBooking.dropoffAddress}${returnFlightInfo}`,
        },
      });

      // Send notifications for both bookings
      await this.sendBookingRequestEmail(booking);
      await this.sendBookingRequestEmail(returnBooking);
      await this.notifyAdminOfNewRequest(booking);
      await this.notifyAdminOfNewRequest(returnBooking);

      // 🆕 Refresh booking objects from database to get updated fields
      const updatedBooking = await this.prisma.booking.findUnique({
        where: { id: booking.id },
        include: { stops: true },
      });

      const updatedReturnBooking = await this.prisma.booking.findUnique({
        where: { id: returnBooking.id },
        include: { stops: true },
      });

      // 🆕 Async flight tracking for OUTBOUND leg (non-blocking)
      if (
        booking.flightNumber &&
        (booking.serviceType === 'AIRPORT_TRANSFER' ||
          booking.serviceType === 'POINT_TO_POINT')
      ) {
        this.validateAndTrackFlight(booking).catch((err) =>
          this.logger.warn(
            `Flight tracking failed for outbound ${booking.id}: ${err.message}`,
          ),
        );
      }

      // 🆕 Async flight tracking for RETURN leg (non-blocking)
      if (
        returnBooking.flightNumber &&
        (returnBooking.serviceType === 'AIRPORT_TRANSFER' ||
          returnBooking.serviceType === 'POINT_TO_POINT')
      ) {
        this.validateAndTrackFlight(returnBooking).catch((err) =>
          this.logger.warn(
            `Flight tracking failed for return ${returnBooking.id}: ${err.message}`,
          ),
        );
      }

      // Return both bookings with combined total
      return {
        booking: updatedBooking,
        returnBooking: updatedReturnBooking,
        isRoundTrip: true,
        combinedTotal:
          Number(booking.estimatedTotal) + Number(returnBooking.estimatedTotal),
        message:
          'Thank you. Your round trip request is being reviewed for availability. Confirmed quotes for both legs will be sent to your email for final approval and payment.',
      };
    }

    // ============================================================
    // ONE-WAY BOOKING: Standard flow
    // ============================================================

    // 4. Send confirmation email to customer
    await this.sendBookingRequestEmail(booking);

    // 5. Notify admin team
    await this.notifyAdminOfNewRequest(booking);

    // 🆕 6. Async flight tracking (non-blocking — booking returns instantly)
    this.logger.log(
      `Flight check: flightNumber=${booking.flightNumber}, serviceType=${booking.serviceType}`,
    );
    if (
      booking.flightNumber &&
      (booking.serviceType === 'AIRPORT_TRANSFER' ||
        booking.serviceType === 'POINT_TO_POINT')
    ) {
      this.logger.log(
        `Starting async flight tracking for booking ${booking.id}`,
      );
      this.validateAndTrackFlight(booking).catch((err) =>
        this.logger.warn(
          `Flight tracking failed for booking ${booking.id}: ${err.message}`,
        ),
      );
    }

    return {
      booking,
      message:
        'Thank you. Your request is being reviewed for availability. A confirmed quote, including our standard 20% service charge, will be sent to your email for final approval and payment.',
    };
  }

  // ============================================================
  // FLIGHT TRACKING — Private helper methods
  // ============================================================

  private async validateAndTrackFlight(booking: Booking): Promise<void> {
    const flightNumber = booking.flightNumber;
    if (!flightNumber) return;

    // Extract date string from pickupDateTime (which is a Date object in Prisma)
    const pickupDate = booking.pickupDateTime.toISOString().split('T')[0]; // "YYYY-MM-DD"
    const isLiveMode = this.flightTrackingService.isWithin24Hours(
      booking.pickupDateTime,
    );
    this.logger.log(
      `validateAndTrackFlight: flight=${flightNumber}, date=${pickupDate}, isLiveMode=${isLiveMode}`,
    );

    if (isLiveMode) {
      // Phase 2: Live mode — flight is within 24 hours
      const status =
        await this.flightTrackingService.getLiveFlightStatus(flightNumber);
      if (!status) {
        // Day-of: flight still not found — remind customer
        this.logger.warn(
          `Day-of flight not found: booking ${booking.id}, flight ${flightNumber}`,
        );
        return;
      }

      // Save flight data to booking (Prisma syntax)
      await this.prisma.booking.update({
        where: { id: booking.id },
        data: {
          flightStatus: status.status,
          flightEstimatedArrival: status.estimatedArrival,
          flightDelayMinutes: status.delayMinutes,
          flightGate: status.gate,
        },
      });

      // "Driver Arrived" SMS — fires when flight status = 'landed'
      if (status.status === 'landed') {
        await this.sendDriverArrivedAlert(booking, status);
      }

      // Dispatch alert if delay > 30 min or cancelled
      if (status.delayMinutes > 30 || status.status === 'cancelled') {
        await this.sendDispatchAlert(booking, status);
      }
    } else {
      // Phase 1: Schedule validation — flight is >24 hours away
      const result = await this.flightTrackingService.validateFlightSchedule(
        flightNumber,
        pickupDate,
      );

      if (result.valid && result.scheduledArrival) {
        await this.prisma.booking.update({
          where: { id: booking.id },
          data: {
            flightScheduledArrival: result.scheduledArrival,
            flightStatus: 'scheduled',
          },
        });
      } else {
        // Flight not found on schedule — flag as manual entry
        await this.prisma.booking.update({
          where: { id: booking.id },
          data: { flightManualEntry: true, flightStatus: 'manual' },
        });
        this.logger.warn(
          `Manual flight entry: booking ${booking.id}, flight ${flightNumber} not found in schedule`,
        );
      }
    }
  }

  // Fires when flight status = 'landed' → SMS to assigned driver + email to admin
  private async sendDriverArrivedAlert(
    booking: Booking,
    status: FlightStatus,
  ): Promise<void> {
    // Re-fetch with driver relation to get driver phone/name
    const fullBooking = await this.prisma.booking.findUnique({
      where: { id: booking.id },
      include: { driver: { include: { user: true } } },
    });
    if (!fullBooking) return;

    await this.notificationsService.notifyFlightLanded(fullBooking, status);
    this.logger.log(
      `Flight landed notifications sent for booking ${booking.id} — flight ${booking.flightNumber}`,
    );
  }

  private async sendDispatchAlert(
    booking: Booking,
    status: FlightStatus,
  ): Promise<void> {
    // Log to backend — can be extended to email/SMS/webhook later
    this.logger.warn(
      `DISPATCH ALERT — Booking ${booking.id}: Flight ${booking.flightNumber} ` +
        `${status.status === 'cancelled' ? 'CANCELLED' : `DELAYED ${status.delayMinutes} min`}. ` +
        `Customer: ${booking.passengerName}. ` +
        `New arrival: ${status.estimatedArrival}`,
    );

    // Mark booking for admin review
    await this.prisma.booking.update({
      where: { id: booking.id },
      data: {
        bookingStatus: 'PENDING_REVIEW',
        adminReviewNotes: `AUTO-ALERT: Flight ${booking.flightNumber} ${
          status.status === 'cancelled'
            ? 'CANCELLED'
            : `delayed ${status.delayMinutes} min. New arrival: ${status.estimatedArrival}`
        }`,
      },
    });
  }

  async validateFlight(flightNumber: string): Promise<{
    valid: boolean;
    found: boolean;
    airline?: string;
    scheduledArrival?: string;
    status?: string;
    origin?: string;
    destination?: string;
  }> {
    if (!flightNumber) return { valid: false, found: false };

    try {
      const result =
        await this.flightTrackingService.getLiveFlightStatus(flightNumber);

      if (!result) {
        return { valid: true, found: false };
      }

      return {
        valid: true,
        found: true,
        airline: result.airline,
        scheduledArrival: result.scheduledArrival,
        status: result.status,
        origin: result.origin,
        destination: result.destination,
      };
    } catch {
      // Fail open — don't block if API is down
      return { valid: true, found: false };
    }
  }

  async getFlightStatus(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking?.flightNumber) return null;

    return {
      flightNumber: booking.flightNumber,
      status: booking.flightStatus || 'unknown',
      scheduledArrival: booking.flightScheduledArrival,
      estimatedArrival: booking.flightEstimatedArrival,
      delayMinutes: booking.flightDelayMinutes || 0,
      gate: booking.flightGate,
    };
  }

  // TEST ONLY — simulate flight landed SMS for a given booking
  async testLandedSms(
    bookingId: string,
  ): Promise<{ sent: boolean; to: string; message: string }> {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking) throw new Error(`Booking ${bookingId} not found`);

    const fakeStatus: FlightStatus = {
      flightNumber: booking.flightNumber || 'TEST123',
      status: 'landed',
      airline: booking.airlineCode || 'TEST',
      scheduledArrival: new Date().toISOString(),
      estimatedArrival: new Date().toISOString(),
      delayMinutes: 0,
      gate: 'B12',
      origin: 'TEST',
      destination: 'TEST',
    };

    await this.sendDriverArrivedAlert(booking as any, fakeStatus);

    const DISPATCH_NUMBER = '+12068953118';
    return {
      sent: true,
      to: DISPATCH_NUMBER,
      message: `✈️ FLIGHT LANDED — Booking ${booking.confirmationId}: Flight ${fakeStatus.flightNumber} has landed. Passenger: ${booking.passengerName}. Pickup: ${booking.pickupAddress}.`,
    };
  }

  async findAll(
    userId: string,
    userRole: UserRole,
    page: number = 1,
    limit: number = 10,
  ) {
    const skip = (page - 1) * limit;

    // Role-based filtering
    const where =
      userRole === UserRole.ADMIN || userRole === UserRole.SUPERVISOR
        ? {} // Admins/Supervisors see all
        : userRole === UserRole.DRIVER
          ? {
              driverId: await this.getDriverProfileId(userId),
            }
          : { userId }; // Customers see only their own

    const [bookings, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        skip,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          driver: {
            select: {
              id: true,
              user: {
                select: {
                  name: true,
                  phone: true,
                },
              },
            },
          },
          vehicle: {
            select: {
              id: true,
              make: true,
              model: true,
              licensePlate: true,
            },
          },
          stops: {
            orderBy: { stopOrder: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.booking.count({ where }),
    ]);

    return {
      data: bookings,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string, userId: string, userRole: UserRole) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        driver: {
          select: {
            id: true,
            user: {
              select: {
                name: true,
                phone: true,
                email: true,
              },
            },
            licenseNumber: true,
          },
        },
        vehicle: {
          select: {
            id: true,
            make: true,
            model: true,
            year: true,
            color: true,
            licensePlate: true,
          },
        },
        stops: {
          orderBy: { stopOrder: 'asc' },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    // Check access permissions
    const driverProfileId = await this.getDriverProfileId(userId);

    if (
      userRole !== UserRole.ADMIN &&
      userRole !== UserRole.SUPERVISOR &&
      booking.userId !== userId &&
      booking.driverId !== driverProfileId
    ) {
      throw new ForbiddenException('You can only view your own bookings');
    }

    return booking;
  }

  async update(
    id: string,
    updateBookingDto: UpdateBookingDto,
    userId: string,
    userRole: UserRole,
  ) {
    const booking = await this.prisma.booking.findUnique({ where: { id } });

    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    // Only customer who created it can update (and only if PENDING)
    if (userRole === UserRole.CUSTOMER) {
      if (booking.userId !== userId) {
        throw new ForbiddenException('You can only update your own bookings');
      }
      if (booking.bookingStatus !== BookingStatus.PENDING_REVIEW) {
        throw new BadRequestException('Can only update pending bookings');
      }
    }

    // Validate pickup date if being updated
    if (updateBookingDto.pickupDateTime) {
      const pickupDate = new Date(updateBookingDto.pickupDateTime);
      if (pickupDate <= new Date()) {
        throw new BadRequestException('Pickup date must be in the future');
      }
      updateBookingDto.pickupDateTime = pickupDate.toISOString();
    }

    // ✅ Auto-update driver and vehicle status when booking is completed or cancelled
    // Check both 'status' and 'bookingStatus' fields (DTO supports both)
    const newStatus = updateBookingDto.bookingStatus;

    if (
      newStatus === BookingStatus.COMPLETED ||
      newStatus === BookingStatus.CANCELLED
    ) {
      if (booking.driverId) {
        // Set driver back to AVAILABLE
        await this.prisma.driverProfile.update({
          where: { id: booking.driverId },
          data: { status: DriverStatus.AVAILABLE },
        });

        this.logger.log(
          `Driver ${booking.driverId} set to AVAILABLE after booking ${id} ${newStatus}`,
        );
      }

      // Set vehicle back to ACTIVE
      if (booking.vehicleId) {
        await this.prisma.vehicle.update({
          where: { id: booking.vehicleId },
          data: { status: VehicleStatus.ACTIVE },
        });

        this.logger.log(
          `Vehicle ${booking.vehicleId} set to ACTIVE after booking ${id} ${newStatus}`,
        );
      }
    }

    // Set driver to ON_TRIP when booking starts
    if (
      newStatus === BookingStatus.IN_PROGRESS &&
      booking.bookingStatus === BookingStatus.DRIVER_ASSIGNED
    ) {
      if (booking.driverId) {
        await this.prisma.driverProfile.update({
          where: { id: booking.driverId },
          data: { status: DriverStatus.ON_TRIP },
        });

        this.logger.log(
          `Driver ${booking.driverId} set to ON_TRIP for booking ${id}`,
        );
      }
    }

    // ✅ Recalculate pricing if distance, vehicleType, serviceType, add-ons, or stops changed
    const shouldRecalculatePricing =
      updateBookingDto.distanceMiles !== undefined ||
      updateBookingDto.vehicleType !== undefined ||
      updateBookingDto.serviceType !== undefined ||
      updateBookingDto.meetAndGreet !== undefined ||
      updateBookingDto.childSeatRearFacing !== undefined ||
      updateBookingDto.childSeatForwardFacing !== undefined ||
      updateBookingDto.boosterSeat !== undefined ||
      updateBookingDto.petTransport !== undefined ||
      updateBookingDto.hours !== undefined ||
      updateBookingDto.stops !== undefined ||
      updateBookingDto.waitTimeMinutes !== undefined;

    if (
      updateBookingDto.passengerCount !== undefined ||
      updateBookingDto.luggageCount !== undefined ||
      updateBookingDto.vehicleType !== undefined
    ) {
      const vehicleType =
        updateBookingDto.vehicleType ?? booking.vehicleType ?? 'SEDAN';
      const passengerCount =
        updateBookingDto.passengerCount ?? booking.passengerCount ?? undefined;
      const luggageCount =
        updateBookingDto.luggageCount ?? booking.luggageCount ?? undefined;

      this.validateVehicleCapacity(vehicleType, passengerCount, luggageCount);
    }

    // Extract stops from DTO (handled separately as it's a relation)
    const stopsData = updateBookingDto.stops;
    if (shouldRecalculatePricing) {
      // Use updated values or fall back to existing booking values (convert Decimal to number)
      const distance = Number(
        updateBookingDto.distanceMiles ?? booking.distanceMiles ?? 10,
      );
      const vehicleType =
        updateBookingDto.vehicleType ?? booking.vehicleType ?? 'SEDAN';
      const serviceType =
        updateBookingDto.serviceType ?? booking.serviceType ?? 'POINT_TO_POINT';
      const hours = updateBookingDto.hours ?? booking.hours ?? 3;
      const meetAndGreet =
        updateBookingDto.meetAndGreet ?? booking.meetAndGreet ?? false;
      const childSeatRearFacing =
        updateBookingDto.childSeatRearFacing ??
        booking.childSeatRearFacing ??
        0;
      const childSeatForwardFacing =
        updateBookingDto.childSeatForwardFacing ??
        booking.childSeatForwardFacing ??
        0;
      const boosterSeat =
        updateBookingDto.boosterSeat ?? booking.boosterSeat ?? 0;

      // Get pickup date/time for pricing calculation
      const pickupDateTimeStr =
        updateBookingDto.pickupDateTime ?? booking.pickupDateTime;
      const pickupDateObj = pickupDateTimeStr
        ? new Date(pickupDateTimeStr)
        : new Date();
      const pickupDate = pickupDateObj.toISOString().split('T')[0];
      const pickupTime = pickupDateObj.toTimeString().slice(0, 5);

      // Calculate new pricing
      const pricingBreakdown = await this.pricingService.calculateQuote({
        serviceType: serviceType as any,
        vehicleType: vehicleType,
        distance: distance,
        pickupDate: pickupDate,
        pickupTime: pickupTime,
        hours: hours,
        meetAndGreet: meetAndGreet,
        childSeatRearFacing: childSeatRearFacing,
        childSeatForwardFacing: childSeatForwardFacing,
        boosterSeat: boosterSeat,
        petTransport:
          updateBookingDto.petTransport ?? booking.petTransport ?? false, // ✅ ADD
        airportCode:
          (updateBookingDto.airportCode ?? booking.airportCode) || undefined, // ✅ ADD
        pickupLocation: updateBookingDto.pickupAddress ?? booking.pickupAddress, // ✅ ADD - Prevents distance API call
        waitTimeMinutes:
          updateBookingDto.waitTimeMinutes ?? booking.waitTimeMinutes ?? 0, // ✅ ADD
        pierPickup:
          (updateBookingDto.pierPickup ?? booking.pierPickup) || undefined,
        pierDropoff:
          (updateBookingDto.pierDropoff ?? booking.pierDropoff) || undefined,
        stops:
          stopsData?.map((stop) => ({
            // ✅ ADD
            address: stop.address,
            stopOrder: stop.stopOrder,
          })) ?? [],
      });

      // Add pricing to update data
      updateBookingDto.baseFare = pricingBreakdown.baseFare;
      updateBookingDto.bookingAdminFee = pricingBreakdown.bookingAdminFee;
      updateBookingDto.serviceCharge = pricingBreakdown.serviceCharge;
      updateBookingDto.afterHoursSurcharge =
        pricingBreakdown.afterHoursSurcharge;
      updateBookingDto.holidaySurcharge = pricingBreakdown.holidaySurcharge;
      updateBookingDto.estimatedTotal = pricingBreakdown.estimatedTotal;
      updateBookingDto.distanceMiles = distance;
      updateBookingDto.rateType = pricingBreakdown.rateType;

      // ✅ ADDED: Update wait time fee from recalculated pricing
      updateBookingDto.waitTimeFee = pricingBreakdown.waitTimeFee;

      this.logger.log(
        `Recalculated pricing for booking ${id}: $${pricingBreakdown.estimatedTotal} (distance: ${distance} mi)`,
      );
    }

    const { stops, ...bookingData } = updateBookingDto;

    // Clean up undefined values before sending to Prisma
    const cleanedData = Object.fromEntries(
      Object.entries(bookingData).filter(([_, v]) => v !== undefined),
    );

    // Handle stops update if provided
    if (stopsData !== undefined) {
      // Delete existing stops for this booking
      await this.prisma.bookingStop.deleteMany({
        where: { bookingId: id },
      });

      // Create new stops if any
      if (stopsData.length > 0) {
        await this.prisma.bookingStop.createMany({
          data: stopsData.map((stop) => ({
            bookingId: id,
            address: stop.address,
            stopOrder: stop.stopOrder,
          })),
        });

        this.logger.log(`Updated ${stopsData.length} stops for booking ${id}`);
      }

      // Update additionalStopFee if not explicitly set
      if (cleanedData.additionalStopFee === undefined) {
        cleanedData.additionalStopFee = stopsData.length * 25;
      }
    }

    return this.prisma.booking.update({
      where: { id },
      data: cleanedData,
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        driver: {
          select: {
            id: true,
            user: { select: { name: true } },
          },
        },
        vehicle: {
          select: { make: true, model: true, licensePlate: true },
        },
        stops: {
          orderBy: { stopOrder: 'asc' },
        },
      },
    });
  }

  async remove(id: string) {
    const booking = await this.prisma.booking.findUnique({ where: { id } });

    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    await this.prisma.booking.delete({ where: { id } });

    return { message: 'Booking deleted successfully' };
  }

  async assignDriver(id: string, assignDriverDto: AssignDriverDto) {
    const booking = await this.prisma.booking.findUnique({ where: { id } });

    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    // Allow driver assignment after payment (QUOTE_APPROVED, PAYMENT_RECEIVED, CONFIRMED)
    // or in PENDING_REVIEW if admin wants to assign early
    const allowedStatuses = [
      BookingStatus.PENDING_REVIEW,
      BookingStatus.QUOTE_SENT,
      BookingStatus.QUOTE_APPROVED,
      BookingStatus.PAYMENT_RECEIVED,
      BookingStatus.CONFIRMED,
    ];

    if (!allowedStatuses.includes(booking.bookingStatus as any)) {
      throw new BadRequestException(
        `Cannot assign driver to booking with status "${booking.bookingStatus}". ` +
          `Allowed statuses: ${allowedStatuses.join(', ')}`,
      );
    }

    // Get vehicleId from DTO or use existing one from booking
    const vehicleId = assignDriverDto.vehicleId || booking.vehicleId;

    if (!vehicleId) {
      throw new BadRequestException(
        'No vehicle specified. Please provide a vehicleId in the request.',
      );
    }

    // Check if driver exists and is available
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id: assignDriverDto.driverId },
    });

    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    if (driver.status !== DriverStatus.AVAILABLE) {
      throw new BadRequestException('Driver is not available');
    }

    // Verify the vehicle exists and is active
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: vehicleId },
    });

    if (!vehicle) {
      throw new NotFoundException('Vehicle not found');
    }

    if (vehicle.status !== 'ACTIVE') {
      throw new BadRequestException('Vehicle is not active');
    }

    // Update booking, driver status, and vehicle status in transaction
    const [updatedBooking] = await this.prisma.$transaction([
      this.prisma.booking.update({
        where: { id },
        data: {
          driverId: assignDriverDto.driverId,
          vehicleId: vehicleId, // Set or update the vehicle
          bookingStatus: BookingStatus.DRIVER_ASSIGNED,
          // SUV at Sedan Rate: keep SEDAN vehicleType so pricing stays at Sedan rate
          ...(assignDriverDto.suvAtSedanRate && { vehicleType: 'SEDAN' }),
        },
        include: {
          user: { select: { name: true, email: true } },
          driver: { select: { user: { select: { name: true } } } },
          vehicle: { select: { make: true, model: true } },
        },
      }),
      this.prisma.driverProfile.update({
        where: { id: assignDriverDto.driverId },
        data: { status: DriverStatus.ON_TRIP },
      }),
      // Set vehicle to IN_USE
      this.prisma.vehicle.update({
        where: { id: vehicleId },
        data: { status: VehicleStatus.IN_USE },
      }),
    ]);

    this.logger.log(`Vehicle ${vehicleId} set to IN_USE for booking ${id}`);

    // ✅ Send notification to customer and driver
    // Need to fetch full booking with all relations for notification
    const fullBooking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        user: { select: { name: true, email: true } },
        driver: {
          select: {
            nickname: true,
            user: { select: { name: true, phone: true, email: true } },
            licenseNumber: true,
            vehicle: {
              select: {
                make: true,
                model: true,
                color: true,
                licensePlate: true,
              },
            },
          },
        },
        vehicle: {
          select: {
            make: true,
            model: true,
            color: true,
            licensePlate: true,
          },
        },
      },
    });

    // Send notifications (don't await - fire and forget)
    if (fullBooking) {
      this.notificationsService
        .notifyDriverAssigned(
          fullBooking,
          fullBooking.driver || {},
          fullBooking.vehicle || {},
        )
        .catch((error) => {
          this.logger.error(
            'Failed to send driver assignment notification',
            error,
          );
        });
    }

    return updatedBooking;
  }

  async cancelBooking(id: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        driver: {
          select: {
            user: {
              select: {
                phone: true,
              },
            },
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    if (booking.bookingStatus === BookingStatus.COMPLETED) {
      throw new BadRequestException('Cannot cancel completed booking');
    }

    if (booking.bookingStatus === BookingStatus.CANCELLED) {
      throw new BadRequestException('Booking is already cancelled');
    }

    // If driver was assigned, free them up. Also free vehicle.
    const updates: any[] = [
      this.prisma.booking.update({
        where: { id },
        data: { bookingStatus: BookingStatus.CANCELLED },
      }),
    ];

    if (booking.driverId) {
      updates.push(
        this.prisma.driverProfile.update({
          where: { id: booking.driverId },
          data: { status: DriverStatus.AVAILABLE },
        }),
      );
    }

    // ✅ NEW: Set vehicle back to ACTIVE
    if (booking.vehicleId) {
      updates.push(
        this.prisma.vehicle.update({
          where: { id: booking.vehicleId },
          data: { status: VehicleStatus.ACTIVE },
        }),
      );
    }

    await this.prisma.$transaction(updates);

    this.notificationsService.notifyBookingCancelled(booking).catch((error) => {
      this.logger.error('Failed to send cancellation notification', error);
    });

    return { message: 'Booking cancelled successfully' };
  }

  private async generateConfirmationId(): Promise<string> {
    // Find the highest existing ABE-### number across ALL bookings
    const START_AT = 101; // per client requirement

    const latest = await this.prisma.booking.findFirst({
      where: {
        confirmationId: { startsWith: 'ABE-' },
      },
      orderBy: { createdAt: 'desc' },
      select: { confirmationId: true },
    });

    let nextNumber = START_AT;

    if (latest?.confirmationId) {
      // Parse the numeric part — e.g. "ABE-143" → 143
      const parsed = parseInt(latest.confirmationId.replace('ABE-', ''), 10);
      if (!isNaN(parsed) && parsed >= START_AT) {
        nextNumber = parsed + 1;
      }
    }

    return `ABE-${nextNumber}`;
  }
  private async getDriverProfileId(userId: string): Promise<string | null> {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { userId },
    });
    return driver?.id || null;
  }

  private validateVehicleCapacity(
    vehicleType: string,
    passengerCount?: number,
    luggageCount?: number,
  ): void {
    // 1. Hard stop for 20+ luggage - EXACT message from client
    if (luggageCount && luggageCount > MAX_LUGGAGE_LIMIT) {
      throw new BadRequestException(CAPACITY_ERROR_MESSAGES.LUGGAGE_HARD_STOP);
    }

    // 2. Hard stop for 14+ passengers
    if (passengerCount && passengerCount > MAX_PASSENGER_LIMIT) {
      throw new BadRequestException(
        `Maximum ${MAX_PASSENGER_LIMIT} passengers allowed. Your request exceeds our fleet's maximum capacity.`,
      );
    }

    // 3. Validate against vehicle-specific limits
    const validation = validateCapacity(
      vehicleType,
      passengerCount,
      luggageCount,
    );

    if (!validation.isValid) {
      throw new BadRequestException(validation.errors[0]);
    }

    // Log warning if vehicle is borderline
    if (validation.warnings.length > 0) {
      this.logger.warn(
        `Capacity warning for ${vehicleType}: ${validation.warnings.join(', ')}`,
      );
    }
  }

  async sendQuoteToCustomer(
    bookingId: string,
    finalQuoteAmount: number,
    adminUserId: string,
    adminNotes?: string,
  ) {
    const booking = await this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        bookingStatus: BookingStatus.QUOTE_SENT,
        finalQuoteAmount,
        adminReviewedBy: adminUserId,
        adminReviewNotes: adminNotes,
        quoteEmailSentAt: new Date(),
      },
    });

    // Send quote email to customer with payment link
    await this.sendQuoteEmail(booking);

    return booking;
  }

  async approveQuote(bookingId: string) {
    return this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        bookingStatus: BookingStatus.QUOTE_APPROVED,
        quoteApprovedAt: new Date(),
      },
    });
  }

  async findByStatus(status: string) {
    return this.prisma.booking.findMany({
      where: { bookingStatus: status as any },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async sendQuoteEmail(booking: any) {
    try {
      // Get the final quote amount (use finalQuoteAmount if set, otherwise estimatedTotal)
      const amount = parseFloat(
        booking.finalQuoteAmount || booking.estimatedTotal || '0',
      );

      if (!booking.passengerEmail) {
        this.logger.error(
          `Cannot send quote email: No passenger email for booking ${booking.id}`,
        );
        return;
      }

      // Check if payment already exists, if not create one
      let payment = await this.prisma.payment.findUnique({
        where: { bookingId: booking.id },
      });

      const paymentResult = await this.paymentsService.createPayment({
        bookingId: booking.id,
        amount: amount,
      });

      // Use the payment from the result, ensuring squarePaymentId is properly typed
      payment = {
        ...paymentResult,
        squarePaymentId: paymentResult.squarePaymentId || null,
      };

      if (!payment) {
        throw new BadRequestException('Failed to create payment record');
      }

      // Build the payment link
      const websiteUrl = process.env.WEBSITE_URL || 'http://localhost:8080';
      const paymentLink = `${websiteUrl}/pay/${payment.id}`;

      // Format pickup date/time
      const pickupDateTime = new Date(booking.pickupDateTime).toLocaleString(
        'en-US',
        {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        },
      );

      // Send the email
      await this.notificationsService.sendPaymentLinkEmail({
        email: booking.passengerEmail,
        passengerName: booking.passengerName,
        confirmationId: booking.confirmationId,
        pickupAddress: booking.pickupAddress,
        dropoffAddress: booking.dropoffAddress,
        pickupDateTime: pickupDateTime,
        amount: amount,
        paymentLink: paymentLink,
      });

      this.logger.log(
        `Quote email sent to ${booking.passengerEmail} for booking ${booking.confirmationId}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to send quote email for booking ${booking.id}:`,
        error.message,
      );
      // Don't throw - let the booking update succeed even if email fails
    }
  }

  private async sendBookingRequestEmail(booking: any) {
    try {
      if (!booking.passengerEmail) {
        this.logger.error(
          `Cannot send confirmation email: No passenger email for booking ${booking.id}`,
        );
        return;
      }

      // Format pickup date/time
      const pickupDateTime = new Date(booking.pickupDateTime).toLocaleString(
        'en-US',
        {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        },
      );

      // Use the notifications service to send booking confirmation
      await this.notificationsService.notifyBookingCreated({
        ...booking,
        pickupDateTime: pickupDateTime,
        estimatedFare: parseFloat(booking.estimatedTotal || '0'),
      });

      this.logger.log(`Booking confirmation sent to ${booking.passengerEmail}`);
    } catch (error) {
      this.logger.error(
        `Failed to send booking confirmation email:`,
        error.message,
      );
    }
  }

  private async notifyAdminOfNewRequest(booking: any) {
    // TODO: Implement admin notification (email/SMS to admin team)
    this.logger.log(
      `New booking request received: ${booking.confirmationId} from ${booking.passengerName}`,
    );
  }

  async updateBookingCalendarEventId(
    bookingId: string,
    calendarEventId: string,
  ) {
    try {
      await this.prisma.booking.update({
        where: { id: bookingId },
        data: { calendarEventId },
      });
      this.logger.log(`Calendar event ID updated for booking ${bookingId}`);
    } catch (error) {
      this.logger.error(
        `Failed to update calendar event ID for booking ${bookingId}:`,
        error.message,
      );
    }
  }

  // 🆕 Approve FBO/Long-Distance booking
  async approveFBOBooking(id: string, userId: string): Promise<Booking> {
    const booking = await this.findOne(id, userId, UserRole.ADMIN);

    if (booking.bookingStatus !== BookingStatus.PENDING_ADMIN_APPROVAL) {
      throw new BadRequestException('Booking is not pending admin approval');
    }

    return this.prisma.booking.update({
      where: { id },
      data: {
        bookingStatus: BookingStatus.PENDING_REVIEW,
        approvedBy: userId,
        approvedAt: new Date(),
      },
    });
  }

  // 🆕 Reject FBO/Long-Distance booking
  async rejectFBOBooking(
    id: string,
    userId: string,
    reason?: string,
  ): Promise<Booking> {
    const booking = await this.findOne(id, userId, UserRole.ADMIN);

    if (booking.bookingStatus !== BookingStatus.PENDING_ADMIN_APPROVAL) {
      throw new BadRequestException('Booking is not pending admin approval');
    }

    return this.prisma.booking.update({
      where: { id },
      data: {
        bookingStatus: BookingStatus.REJECTED,
        rejectedBy: userId,
        rejectedAt: new Date(),
        rejectionReason: reason,
      },
    });
  }

  // 🆕 Get all bookings needing admin approval
  async findNeedingApproval(): Promise<Booking[]> {
    return this.prisma.booking.findMany({
      where: {
        bookingStatus: BookingStatus.PENDING_ADMIN_APPROVAL,
      },
      orderBy: { createdAt: 'asc' },
      include: {
        user: true,
        vehicle: true,
        driver: true,
        stops: true,
      },
    });
  }

  /**
   * Create a two-leg event split booking
   */
  async createEventSplitBooking(dto: CreateEventSplitBookingDto) {
    const mode = dto.mode || 'BOTH';

    // Calculate distance for pricing
    const leg1Distance = await this.calculateDistance(
      dto.leg1.pickup.address,
      dto.leg1.dropoff.address,
    );

    // Determine the active leg's date/time
    const activeLegDate =
      mode === 'PICKUP'
        ? new Date(dto.leg2.scheduledTime)
        : new Date(dto.leg1.scheduledTime);
    const activeDateStr = activeLegDate.toISOString().split('T')[0];
    const activeTimeStr = activeLegDate.toTimeString().slice(0, 5);

    // Map DTO vehicle types to pricing vehicle types
    const vehicleTypeMap: Record<string, string> = {
      EXECUTIVE_SEDAN: 'SEDAN',
      LUXURY_SUV: 'SUV',
      EXECUTIVE_VAN_10: 'VAN_10',
      EXECUTIVE_VAN_14: 'VAN_14',
    };
    const pricingVehicleType =
      vehicleTypeMap[dto.vehicleType] || dto.vehicleType;

    // Use the SAME pricing function as the quote for consistency
    const quoteInput: any = {
      serviceType: 'SPECIAL_EVENT_SPLIT',
      vehicleType: pricingVehicleType,
      distance: leg1Distance,
      pickupDate: activeDateStr,
      pickupTime: activeTimeStr,
      mode,
    };

    // For BOTH mode, add return date/time
    if (mode === 'BOTH') {
      const leg2Date = new Date(dto.leg2.scheduledTime);
      quoteInput.returnDate = leg2Date.toISOString().split('T')[0];
      quoteInput.returnTime = leg2Date.toTimeString().slice(0, 5);
    }

    const quoteResult =
      this.pricingService.calculateEventSplitQuote(quoteInput);

    // Get venue info
    const venue = this.pricingService.getVenueDetails(dto.venueId);

    // Shared booking fields
    const sharedFields = {
      serviceType: 'SPECIAL_EVENT_SPLIT' as any,
      vehicleType: dto.vehicleType,
      passengerName: dto.customerName,
      passengerEmail: dto.customerEmail,
      passengerPhone: dto.customerPhone,
      bookingStatus: 'PENDING_REVIEW' as any,
      venueId: dto.venueId,
      venueName: venue?.name || dto.customVenueAddress,
      meetingPoint: venue?.meetingPoint,
      distanceMiles: leg1Distance,
    };

    // =============================================
    // ONE-WAY: DROPOFF only — create 1 booking
    // =============================================
    if (mode === 'DROPOFF') {
      const booking = await this.prisma.booking.create({
        data: {
          ...sharedFields,
          confirmationId: await this.generateConfirmationId(),
          pickupAddress: dto.leg1.pickup.address,
          dropoffAddress: dto.leg1.dropoff.address,
          pickupDateTime: activeLegDate,
          baseFare: quoteResult.leg1?.subtotal || 0,
          serviceCharge: this.roundToTwo(
            (quoteResult.leg1?.subtotal || 0) * 0.2,
          ),
          bookingAdminFee: 3.0,
          afterHoursSurcharge: quoteResult.leg1?.afterHoursSurcharge || 0,
          holidaySurcharge: quoteResult.leg1?.holidaySurcharge || 0,
          estimatedTotal: quoteResult.combinedTotal,
          specialInstructions: dto.specialInstructions || '',
          isRoundTrip: false,
        },
      });

      await this.notificationsService.sendEventSplitConfirmation(booking);
      return {
        success: true,
        bookingId: booking.id,
        message: 'Event split booking created successfully',
        data: booking,
      };
    }

    // =============================================
    // ONE-WAY: PICKUP only — create 1 booking
    // =============================================
    if (mode === 'PICKUP') {
      const booking = await this.prisma.booking.create({
        data: {
          ...sharedFields,
          confirmationId: await this.generateConfirmationId(),
          pickupAddress: dto.leg2.pickup.address,
          dropoffAddress: dto.leg2.dropoff.address,
          pickupDateTime: activeLegDate,
          baseFare: quoteResult.leg2?.subtotal || 0,
          serviceCharge: this.roundToTwo(
            (quoteResult.leg2?.subtotal || 0) * 0.2,
          ),
          bookingAdminFee: 3.0,
          afterHoursSurcharge: quoteResult.leg2?.afterHoursSurcharge || 0,
          holidaySurcharge: quoteResult.leg2?.holidaySurcharge || 0,
          estimatedTotal: quoteResult.combinedTotal,
          specialInstructions: dto.specialInstructions || '',
          isRoundTrip: false,
        },
      });

      await this.notificationsService.sendEventSplitConfirmation(booking);
      return {
        success: true,
        bookingId: booking.id,
        message: 'Event split booking created successfully',
        data: booking,
      };
    }

    // =============================================
    // BOTH: Drop-off + Pickup — create 2 linked bookings
    // =============================================
    const leg1Date = new Date(dto.leg1.scheduledTime);
    const leg2Date = new Date(dto.leg2.scheduledTime);

    // Split combined total proportionally between legs
    const leg1Subtotal = quoteResult.leg1?.subtotal || 0;
    const leg2Subtotal = quoteResult.leg2?.subtotal || 0;
    const totalSubtotal = leg1Subtotal + leg2Subtotal;
    const leg1Share = totalSubtotal > 0 ? leg1Subtotal / totalSubtotal : 0.5;
    const leg1Total = this.roundToTwo(quoteResult.combinedTotal * leg1Share);
    const leg2Total = this.roundToTwo(quoteResult.combinedTotal - leg1Total);

    // Create Leg 1 booking (Drop-off at venue)
    const leg1Booking = await this.prisma.booking.create({
      data: {
        ...sharedFields,
        confirmationId: await this.generateConfirmationId(),
        pickupAddress: dto.leg1.pickup.address,
        dropoffAddress: dto.leg1.dropoff.address,
        pickupDateTime: leg1Date,
        baseFare: leg1Subtotal,
        serviceCharge: this.roundToTwo(leg1Subtotal * 0.2),
        bookingAdminFee: 3.0,
        afterHoursSurcharge: quoteResult.leg1?.afterHoursSurcharge || 0,
        holidaySurcharge: quoteResult.leg1?.holidaySurcharge || 0,
        estimatedTotal: leg1Total,
        specialInstructions: dto.specialInstructions
          ? `[LEG 1 - DROP-OFF] ${dto.specialInstructions}`
          : '[LEG 1 - DROP-OFF]',
        isRoundTrip: true,
      },
    });

    // Create Leg 2 booking (Pickup from venue)
    const leg2Booking = await this.prisma.booking.create({
      data: {
        ...sharedFields,
        confirmationId: await this.generateConfirmationId(),
        pickupAddress: dto.leg2.pickup.address,
        dropoffAddress: dto.leg2.dropoff.address,
        pickupDateTime: leg2Date,
        baseFare: leg2Subtotal,
        serviceCharge: this.roundToTwo(leg2Subtotal * 0.2),
        bookingAdminFee: 0, // Only charge once
        afterHoursSurcharge: quoteResult.leg2?.afterHoursSurcharge || 0,
        holidaySurcharge: quoteResult.leg2?.holidaySurcharge || 0,
        estimatedTotal: leg2Total,
        specialInstructions: dto.specialInstructions
          ? `[LEG 2 - PICKUP] ${dto.specialInstructions}`
          : '[LEG 2 - PICKUP]',
        isRoundTrip: true,
        linkedBookingId: leg1Booking.id,
      },
    });

    // Link leg1 back to leg2
    await this.prisma.booking.update({
      where: { id: leg1Booking.id },
      data: { linkedBookingId: leg2Booking.id },
    });

    await this.notificationsService.sendEventSplitConfirmation(leg1Booking);

    return {
      success: true,
      bookingId: leg1Booking.id,
      message: 'Event split booking created successfully',
      data: leg1Booking,
    };
  }

  private roundToTwo(value: number): number {
    return Math.round(value * 100) / 100;
  }

  /**
   * Calculate distance between two addresses using Google Maps API
   */
  async calculateDistance(
    origin: string,
    destination: string,
  ): Promise<number> {
    // Implementation using Google Maps Distance Matrix API
    // This should already exist in your service, but here's the pattern:

    const result = await this.distanceService.getDistanceMatrix(
      origin,
      destination,
    );
    return result.distanceMiles;
  }
}
