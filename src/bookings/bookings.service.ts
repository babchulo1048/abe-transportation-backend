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

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private prisma: PrismaService,
    private pricingService: PricingService,
    private notificationsService: NotificationsService,
    @Inject(forwardRef(() => PaymentsService))
    private paymentsService: PaymentsService,
  ) {}

  async createBookingRequest(createBookingDto: CreateBookingRequestDto) {
    // 1. Calculate pricing breakdown
    const pricingBreakdown = this.pricingService.calculateQuote({
      serviceType: createBookingDto.serviceType,
      vehicleType: createBookingDto.vehicleType || 'SEDAN',
      distance: createBookingDto.distance || 10, // Default distance if not provided
      pickupDate: createBookingDto.pickupDate,
      pickupTime: createBookingDto.pickupTime,
      airportCode: createBookingDto.airportCode,
      meetAndGreet: createBookingDto.meetAndGreet,
      childSeatRearFacing: createBookingDto.childSeatRearFacing,
      childSeatForwardFacing: createBookingDto.childSeatForwardFacing,
      boosterSeat: createBookingDto.boosterSeat,
      petTransport: createBookingDto.petTransport,
      hours: createBookingDto.hours,
      // Multi-stop
      stops: createBookingDto.stops,
      // Legacy fields
      pickupLocation: createBookingDto.pickupLocation,
      dropoffLocation: createBookingDto.dropoffLocation,
    });

    // 2. Validate vehicle restrictions
    const hasChildSeats =
      (createBookingDto.childSeatRearFacing || 0) > 0 ||
      (createBookingDto.childSeatForwardFacing || 0) > 0 ||
      (createBookingDto.boosterSeat || 0) > 0;

    const hasPets = createBookingDto.petTransport === true;

    if (
      (hasChildSeats || hasPets) &&
      createBookingDto.vehicleType === 'SEDAN'
    ) {
      throw new BadRequestException(
        'Child seats and pet transport require SUV or Van vehicle type',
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

    // 3. Create booking with PENDING_REVIEW status
    const booking = await this.prisma.booking.create({
      data: {
        confirmationId: await this.generateConfirmationId(),
        passengerName: `${createBookingDto.firstName} ${createBookingDto.lastName}`,
        passengerPhone: createBookingDto.phone,
        passengerEmail: createBookingDto.email,
        pickupAddress: createBookingDto.pickupLocation,
        dropoffAddress: createBookingDto.dropoffLocation,
        pickupDateTime: new Date(
          `${createBookingDto.pickupDate}T${createBookingDto.pickupTime}:00`,
        ),
        serviceType: createBookingDto.serviceType,
        vehicleType: createBookingDto.vehicleType || 'SEDAN', // Save vehicle type
        bookingStatus: 'PENDING_REVIEW',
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

        // Commercial flight fields
        airlineCode: createBookingDto.airlineCode,
        flightNumber: createBookingDto.flightNumber,
        hasGlobalEntry: createBookingDto.hasGlobalEntry || false,
        carryOnOnly: createBookingDto.carryOnOnly || false,

        // Private aviation fields
        tailNumber: createBookingDto.tailNumber,
        pilotContact: createBookingDto.pilotContact,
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

    // 4. Send confirmation email to customer
    await this.sendBookingRequestEmail(booking);

    // 5. Notify admin team
    await this.notifyAdminOfNewRequest(booking);

    return {
      booking,
      message:
        'Thank you. Your request is being reviewed for availability. A confirmed quote, including our standard 20% service charge, will be sent to your email for final approval and payment.',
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
    const newStatus = updateBookingDto.bookingStatus || updateBookingDto.status;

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
      updateBookingDto.stops !== undefined;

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
      const pricingBreakdown = this.pricingService.calculateQuote({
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

      this.logger.log(
        `Recalculated pricing for booking ${id}: $${pricingBreakdown.estimatedTotal} (distance: ${distance} mi)`,
      );
    }

    // Extract stops from DTO (handled separately as it's a relation)
    const { stops: stopsData, ...bookingData } = updateBookingDto;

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
            user: { select: { name: true, phone: true, email: true } },
            licenseNumber: true,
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
    const year = new Date().getFullYear();

    // Count bookings created this year
    const startOfYear = new Date(`${year}-01-01T00:00:00.000Z`);
    const startOfNextYear = new Date(`${year + 1}-01-01T00:00:00.000Z`);

    const count = await this.prisma.booking.count({
      where: {
        createdAt: {
          gte: startOfYear,
          lt: startOfNextYear,
        },
      },
    });

    // Next number is count + 1
    const nextNumber = count + 1;

    return `A.B.E. ${year}-${nextNumber}`;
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
}
