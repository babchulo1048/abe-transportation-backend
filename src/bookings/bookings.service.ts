import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { PricingService } from '../pricing/pricing.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { AssignDriverDto } from './dto/assign-driver.dto';
import {
  UserRole,
  BookingStatus,
  DriverStatus,
  VehicleStatus,
} from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private prisma: PrismaService,
    private pricingService: PricingService,
    private notificationsService: NotificationsService,
  ) {}

  // async create(createBookingDto: CreateBookingDto, userId: string) {
  //   // Generate confirmation ID
  //   const confirmationId = `BK-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

  //   // ✅ Calculate fare using pricing service
  //   let calculatedFare: number | null = null;
  //   try {
  //     const quoteResult = await this.pricingService.calculateQuote({
  //       pickupAddress: createBookingDto.pickupAddress,
  //       dropoffAddress: createBookingDto.dropoffAddress,
  //       type: createBookingDto.type,
  //       hours: createBookingDto.hours,
  //     });
  //     calculatedFare = quoteResult.totalFare;
  //     this.logger.log(`Calculated fare for booking: $${calculatedFare}`);
  //   } catch (error) {
  //     this.logger.warn(
  //       `Failed to calculate fare: ${error.message}. Booking will be created without fare.`,
  //     );
  //     // Continue creating booking even if pricing fails
  //   }

  //   const booking = await this.prisma.booking.create({
  //     data: {
  //       ...createBookingDto,
  //       userId: userId,
  //       confirmationId,
  //       status: 'PENDING',
  //       pickupDateTime: new Date(createBookingDto.pickupDateTime),
  //       calculatedFare, // ✅ Include calculated fare
  //     },
  //     include: {
  //       user: {
  //         select: {
  //           name: true,
  //           email: true,
  //         },
  //       },
  //       driver: {
  //         select: {
  //           user: {
  //             select: {
  //               name: true,
  //             },
  //           },
  //         },
  //       },
  //       vehicle: {
  //         select: {
  //           make: true,
  //           model: true,
  //         },
  //       },
  //     },
  //   });

  //   return booking;
  // }
  async create(createBookingDto: CreateBookingDto, userId: string | null) {
    // Generate confirmation ID
    const confirmationId = `BK-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // ✅ Calculate fare using pricing service
    let calculatedFare: number | null = null;
    try {
      const quoteResult = await this.pricingService.calculateQuote({
        pickupAddress: createBookingDto.pickupAddress,
        dropoffAddress: createBookingDto.dropoffAddress,
        type: createBookingDto.type,
        hours: createBookingDto.hours,
      });
      calculatedFare = quoteResult.totalFare;
      this.logger.log(`Calculated fare for booking: $${calculatedFare}`);
    } catch (error) {
      this.logger.warn(
        `Failed to calculate fare: ${error.message}. Booking will be created without fare.`,
      );
    }

    // ✅ If no userId, create or find a guest user based on email
    let finalUserId = userId;
    if (!finalUserId && createBookingDto.passengerEmail) {
      // Try to find existing user by email
      let guestUser = await this.prisma.user.findUnique({
        where: { email: createBookingDto.passengerEmail },
      });

      // If not found, create a new guest user
      if (!guestUser) {
        guestUser = await this.prisma.user.create({
          data: {
            email: createBookingDto.passengerEmail,
            name: createBookingDto.passengerName,
            phone: createBookingDto.passengerPhone,
            role: 'CUSTOMER',
            emailVerified: false,
          },
        });
        this.logger.log(`Created guest user: ${guestUser.email}`);
      }
      finalUserId = guestUser.id;
    }

    // Ensure we have a userId
    if (!finalUserId) {
      throw new BadRequestException('User ID or passenger email is required');
    }

    const booking = await this.prisma.booking.create({
      data: {
        type: createBookingDto.type,
        passengerName: createBookingDto.passengerName,
        passengerPhone: createBookingDto.passengerPhone,
        passengerEmail: createBookingDto.passengerEmail,
        pickupAddress: createBookingDto.pickupAddress,
        dropoffAddress: createBookingDto.dropoffAddress,
        pickupDateTime: new Date(createBookingDto.pickupDateTime),
        hours: createBookingDto.hours,
        specialInstructions: createBookingDto.specialInstructions,
        vehicleId: createBookingDto.vehicleId,
        userId: finalUserId,
        confirmationId,
        status: 'PENDING',
        calculatedFare,
      },
      include: {
        user: {
          select: {
            name: true,
            email: true,
          },
        },
        driver: {
          select: {
            user: {
              select: {
                name: true,
              },
            },
          },
        },
        vehicle: {
          select: {
            make: true,
            model: true,
          },
        },
      },
    });

    return booking;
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
      if (booking.status !== BookingStatus.PENDING) {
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
    if (
      updateBookingDto.status === BookingStatus.COMPLETED ||
      updateBookingDto.status === BookingStatus.CANCELLED
    ) {
      if (booking.driverId) {
        // Set driver back to AVAILABLE
        await this.prisma.driverProfile.update({
          where: { id: booking.driverId },
          data: { status: DriverStatus.AVAILABLE },
        });

        this.logger.log(
          `Driver ${booking.driverId} set to AVAILABLE after booking ${id} ${updateBookingDto.status}`,
        );
      }

      // ✅ NEW: Set vehicle back to ACTIVE
      if (booking.vehicleId) {
        await this.prisma.vehicle.update({
          where: { id: booking.vehicleId },
          data: { status: VehicleStatus.ACTIVE },
        });

        this.logger.log(
          `Vehicle ${booking.vehicleId} set to ACTIVE after booking ${id} ${updateBookingDto.status}`,
        );
      }
    }

    // ✅ NEW: Set driver to ON_TRIP when booking starts
    if (
      updateBookingDto.status === BookingStatus.EN_ROUTE &&
      booking.status === BookingStatus.ASSIGNED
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

    return this.prisma.booking.update({
      where: { id },
      data: updateBookingDto,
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

    if (booking.status !== BookingStatus.PENDING) {
      throw new BadRequestException(
        'Can only assign driver to pending bookings',
      );
    }

    // Check if booking has a vehicle assigned
    if (!booking.vehicleId) {
      throw new BadRequestException(
        'Booking does not have a vehicle assigned. Vehicle must be selected during booking creation.',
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

    // Verify the vehicle is still active
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: booking.vehicleId },
    });

    if (!vehicle) {
      throw new NotFoundException('Vehicle not found');
    }

    if (vehicle.status !== 'ACTIVE') {
      throw new BadRequestException('Vehicle is not active');
    }

    // Update booking and driver status in transaction
    // Update booking, driver status, and vehicle status in transaction
    const [updatedBooking] = await this.prisma.$transaction([
      this.prisma.booking.update({
        where: { id },
        data: {
          driverId: assignDriverDto.driverId,
          status: BookingStatus.ASSIGNED,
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
      // ✅ NEW: Set vehicle to IN_USE
      this.prisma.vehicle.update({
        where: { id: booking.vehicleId },
        data: { status: VehicleStatus.IN_USE },
      }),
    ]);

    this.logger.log(
      `Vehicle ${booking.vehicleId} set to IN_USE for booking ${id}`,
    );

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
    this.notificationsService
      .notifyDriverAssigned(fullBooking)
      .catch((error) => {
        this.logger.error(
          'Failed to send driver assignment notification',
          error,
        );
      });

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

    if (booking.status === BookingStatus.COMPLETED) {
      throw new BadRequestException('Cannot cancel completed booking');
    }

    if (booking.status === BookingStatus.CANCELLED) {
      throw new BadRequestException('Booking is already cancelled');
    }

    // If driver was assigned, free them up. Also free vehicle.
    const updates: any[] = [
      this.prisma.booking.update({
        where: { id },
        data: { status: BookingStatus.CANCELLED },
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

  private generateConfirmationId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `BK-${timestamp}-${random}`;
  }

  private async getDriverProfileId(userId: string): Promise<string | null> {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { userId },
    });
    return driver?.id || null;
  }
}
