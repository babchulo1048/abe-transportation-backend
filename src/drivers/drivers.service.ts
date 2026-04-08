import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateDriverDto } from './dto/create-driver.dto';
import { UpdateDriverDto } from './dto/update-driver.dto';
import { UpdateDriverStatusDto } from './dto/update-driver-status.dto';
import { DriverStatus, UserRole } from '@prisma/client';
import { RegisterDriverDto } from './dto/register-driver.dto';
import { RegisterChauffeurDto } from './dto/register-chauffeur.dto';
import * as bcrypt from 'bcrypt';

@Injectable()
export class DriversService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get current driver profile by userId
   * Used for /drivers/me endpoint
   */
  async getMyProfile(userId: string) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
          },
        },
      },
    });

    if (!driver) {
      throw new NotFoundException('Driver profile not found');
    }

    return driver;
  }

  /**
   * Get driver statistics and current bookings
   * Used for /drivers/me/stats endpoint
   */
  async getMyStats(userId: string) {
    // Get driver profile
    const driver = await this.getMyProfile(userId);

    // Get all bookings where driver is assigned
    const driverBookings = await this.prisma.booking.findMany({
      where: {
        driverId: driver.id,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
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
        stops: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Get pending assignments (bookings without driver, status PENDING)
    const pendingAssignments = await this.prisma.booking.findMany({
      where: {
        bookingStatus: 'PENDING_REVIEW',
        driverId: null,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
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
      orderBy: {
        createdAt: 'desc',
      },
      take: 10, // Limit to 10 pending assignments
    });

    // Get active bookings (ASSIGNED or IN_PROGRESS)
    const activeBookings = driverBookings.filter(
      (booking) =>
        booking.bookingStatus === 'DRIVER_ASSIGNED' ||
        booking.bookingStatus === 'IN_PROGRESS',
    );

    // Calculate today's stats
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayBookings = driverBookings.filter((booking) => {
      const bookingDate = new Date(booking.createdAt);
      bookingDate.setHours(0, 0, 0, 0);
      return bookingDate.getTime() === today.getTime();
    });

    const completedToday = todayBookings.filter(
      (booking) => booking.bookingStatus === 'COMPLETED',
    ).length;

    // Get payments for today's completed bookings
    const todayCompletedBookingIds = todayBookings
      .filter((b) => b.bookingStatus === 'COMPLETED')
      .map((b) => b.id);

    const todayPayments = await this.prisma.payment.findMany({
      where: {
        bookingId: { in: todayCompletedBookingIds },
        status: 'PAID',
      },
    });

    const todayEarnings = todayPayments.reduce(
      (sum, payment) => sum + Number(payment.amount),
      0,
    );

    // Calculate overall stats
    const completedBookings = driverBookings.filter(
      (booking) => booking.bookingStatus === 'COMPLETED',
    );

    const completedBookingIds = completedBookings.map((b) => b.id);

    const allPayments = await this.prisma.payment.findMany({
      where: {
        bookingId: { in: completedBookingIds },
        status: 'PAID',
      },
    });

    const totalEarnings = allPayments.reduce(
      (sum, payment) => sum + Number(payment.amount),
      0,
    );

    const completionRate =
      driverBookings.length > 0
        ? Math.round((completedBookings.length / driverBookings.length) * 100)
        : 0;

    // Format response
    return {
      profile: {
        id: driver.id,
        userId: driver.userId,
        licenseNumber: driver.licenseNumber,
        licenseExpiryDate: driver.licenseExpiryDate,
        insuranceExpiryDate: driver.insuranceExpiryDate,
        status: driver.status,
        user: {
          id: driver.user.id,
          name: driver.user.name,
          email: driver.user.email,
          phone: driver.user.phone,
        },
      },
      todayBookings: todayBookings.length,
      completedToday,
      todayEarnings: Math.round(todayEarnings * 100) / 100,
      totalBookings: driverBookings.length,
      completedBookings: completedBookings.length,
      totalEarnings: Math.round(totalEarnings * 100) / 100,
      completionRate,
      pendingAssignments: pendingAssignments.map((booking) => ({
        id: booking.id,
        type: booking.type,
        confirmationId: booking.confirmationId,
        passengerName: booking.passengerName,
        passengerPhone: booking.passengerPhone,
        passengerEmail: booking.passengerEmail,
        pickupAddress: booking.pickupAddress,
        dropoffAddress: booking.dropoffAddress,
        pickupDateTime: booking.pickupDateTime,
        bookingStatus: booking.bookingStatus,
        customer: booking.user,
        vehicle: booking.vehicle,
      })),
      activeBookings: activeBookings.map((booking) => ({
        id: booking.id,
        type: booking.type,
        serviceType: booking.serviceType,
        confirmationId: booking.confirmationId,
        passengerName: booking.passengerName,
        passengerPhone: booking.passengerPhone,
        passengerEmail: booking.passengerEmail,
        pickupAddress: booking.pickupAddress,
        dropoffAddress: booking.dropoffAddress,
        pickupDateTime: booking.pickupDateTime,
        bookingStatus: booking.bookingStatus,
        customer: booking.user,
        vehicle: booking.vehicle,
        // Dispatch consolidation fields
        passengerCount: booking.passengerCount,
        luggageCount: booking.luggageCount,
        meetAndGreet: booking.meetAndGreet,
        childSeatRearFacing: booking.childSeatRearFacing,
        childSeatForwardFacing: booking.childSeatForwardFacing,
        boosterSeat: booking.boosterSeat,
        flightNumber: booking.flightNumber,
        airlineCode: booking.airlineCode,
        specialInstructions: booking.specialInstructions,
        stops: booking.stops,
      })),
    };
  }

  async create(createDriverDto: CreateDriverDto) {
    const { userId, licenseExpiryDate, insuranceExpiryDate, ...rest } =
      createDriverDto;

    // 1. Check if user exists and has DRIVER role
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.role !== UserRole.DRIVER) {
      throw new BadRequestException(
        'User must have DRIVER role to create driver profile',
      );
    }

    // 2. Check if driver profile already exists for this user
    const existingDriver = await this.prisma.driverProfile.findUnique({
      where: { userId },
    });

    if (existingDriver) {
      throw new ConflictException(
        'Driver profile already exists for this user',
      );
    }

    // 3. Validate expiry dates
    const licenseExpiry = new Date(licenseExpiryDate);
    const insuranceExpiry = new Date(insuranceExpiryDate);
    const now = new Date();

    if (licenseExpiry <= now) {
      throw new BadRequestException('License has expired or expires today');
    }

    if (insuranceExpiry <= now) {
      throw new BadRequestException('Insurance has expired or expires today');
    }

    // 4. Create driver profile
    const driver = await this.prisma.driverProfile.create({
      data: {
        ...rest,
        userId,
        licenseExpiryDate: licenseExpiry,
        insuranceExpiryDate: insuranceExpiry,
        status: DriverStatus.AVAILABLE,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
      },
    });

    return driver;
  }

  async registerChauffeur(
    dto: RegisterChauffeurDto,
    files?: {
      vehicleImage?: Express.Multer.File[];
      insuranceCert?: Express.Multer.File[];
      portPermit?: Express.Multer.File[];
      forHirePermit?: Express.Multer.File[];
      limoCredentials?: Express.Multer.File[];
    },
  ) {
    // Map category to capacity
    const capacityMap = {
      SEDAN: 3,
      SUV: 6,
      VAN_10: 10,
      VAN_14: 14,
    };

    const nameParts = dto.fullName.trim().split(' ');
    const firstName = nameParts[0];
    const lastName = nameParts.slice(1).join(' ') || firstName;
    const password = dto.password || 'Chauffeur@123!';

    return this.prisma.$transaction(async (tx) => {
      // 1. Check uniqueness
      const existingUser = await tx.user.findUnique({
        where: { email: dto.email },
      });
      if (existingUser) {
        throw new BadRequestException('Email already registered');
      }

      const existingLicense = await tx.driverProfile.findUnique({
        where: { licenseNumber: dto.licenseNumber },
      });
      if (existingLicense) {
        throw new BadRequestException('License number already registered');
      }

      const existingPlate = await tx.vehicle.findUnique({
        where: { licensePlate: dto.vehiclePlate },
      });
      if (existingPlate) {
        throw new BadRequestException('License plate already registered');
      }

      // 2. Create Vehicle
      const vehicle = await tx.vehicle.create({
        data: {
          make: dto.vehicleMake,
          model: dto.vehicleModel,
          year: dto.vehicleYear,
          color: dto.vehicleColor,
          licensePlate: dto.vehiclePlate,
          capacity: capacityMap[dto.vehicleCategory] || 3,
          category: dto.vehicleCategory,
          status: 'ACTIVE',
          imageFilename: files?.vehicleImage?.[0]?.filename || null,
        },
      });

      // 3. Create User
      const hashedPassword = await bcrypt.hash(password, 10);
      const user = await tx.user.create({
        data: {
          email: dto.email,
          name: dto.fullName,
          firstName,
          lastName,
          phone: dto.mobile,
          role: 'DRIVER',
          emailVerified: false,
          accounts: {
            create: {
              accountId: dto.email,
              providerId: 'credential',
              password: hashedPassword,
            },
          },
        },
      });

      // 4. Create DriverProfile linked to vehicle
      const driverProfile = await tx.driverProfile.create({
        data: {
          userId: user.id,
          licenseNumber: dto.licenseNumber,
          licenseExpiryDate: new Date(dto.licenseExpiryDate),
          insuranceExpiryDate: new Date(dto.insuranceExpiryDate),
          nickname: dto.nickname,
          vehicleId: vehicle.id,
          insuranceCertPath: files?.insuranceCert?.[0]?.filename || null,
          portPermitPath: files?.portPermit?.[0]?.filename || null,
          forHirePermitPath: files?.forHirePermit?.[0]?.filename || null,
          limoCredentialsPath: files?.limoCredentials?.[0]?.filename || null,
          status: 'OFFLINE',
        },
      });

      return {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        driverProfile,
        vehicle,
      };
    });
  }

  async findAll(page: number = 1, limit: number = 10, status?: DriverStatus) {
    const skip = (page - 1) * limit;
    const where = status ? { status } : {};

    const [drivers, total] = await Promise.all([
      this.prisma.driverProfile.findMany({
        where,
        skip,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              name: true,
              role: true,
            },
          },
          vehicle: true,
          bookings: {
            where: {
              bookingStatus: {
                in: ['DRIVER_ASSIGNED', 'IN_PROGRESS'],
              },
            },
            select: {
              id: true,
              confirmationId: true,
              bookingStatus: true,
              pickupAddress: true,
              pickupDateTime: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.driverProfile.count({ where }),
    ]);

    return {
      data: drivers,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findAvailable() {
    const drivers = await this.prisma.driverProfile.findMany({
      where: {
        status: DriverStatus.AVAILABLE,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
        vehicle: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return drivers;
  }

  async findOne(id: string) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            createdAt: true,
          },
        },
        bookings: {
          where: {
            bookingStatus: {
              in: ['DRIVER_ASSIGNED', 'IN_PROGRESS'],
            },
          },
          include: {
            vehicle: true,
          },
          orderBy: { pickupDateTime: 'asc' },
        },
      },
    });

    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    const now = new Date();
    const licenseExpired = driver.licenseExpiryDate <= now;
    const insuranceExpired = driver.insuranceExpiryDate <= now;

    return {
      ...driver,
      licenseExpired,
      insuranceExpired,
    };
  }

  async findByUserId(userId: string) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
        bookings: {
          where: {
            bookingStatus: {
              in: ['DRIVER_ASSIGNED', 'IN_PROGRESS'],
            },
          },
          include: {
            vehicle: true,
          },
          orderBy: { pickupDateTime: 'asc' },
        },
      },
    });

    if (!driver) {
      throw new NotFoundException('Driver profile not found for this user');
    }

    return driver;
  }

  async update(id: string, updateDriverDto: UpdateDriverDto) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id },
    });

    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    const now = new Date();

    if (updateDriverDto.licenseExpiryDate) {
      const licenseExpiry = new Date(updateDriverDto.licenseExpiryDate);
      if (licenseExpiry <= now) {
        throw new BadRequestException('License has expired or expires today');
      }
    }

    if (updateDriverDto.insuranceExpiryDate) {
      const insuranceExpiry = new Date(updateDriverDto.insuranceExpiryDate);
      if (insuranceExpiry <= now) {
        throw new BadRequestException('Insurance has expired or expires today');
      }
    }

    const updated = await this.prisma.driverProfile.update({
      where: { id },
      data: {
        ...updateDriverDto,
        licenseExpiryDate: updateDriverDto.licenseExpiryDate
          ? new Date(updateDriverDto.licenseExpiryDate)
          : undefined,
        insuranceExpiryDate: updateDriverDto.insuranceExpiryDate
          ? new Date(updateDriverDto.insuranceExpiryDate)
          : undefined,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
      },
    });

    return updated;
  }

  async updateStatus(id: string, updateStatusDto: UpdateDriverStatusDto) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id },
    });

    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    if (updateStatusDto.status === DriverStatus.ON_TRIP) {
      throw new BadRequestException(
        'Cannot manually set status to ON_TRIP. Status is set automatically when driver is assigned to a booking.',
      );
    }

    const updated = await this.prisma.driverProfile.update({
      where: { id },
      data: { status: updateStatusDto.status },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
      },
    });

    return updated;
  }

  async remove(id: string) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id },
      include: {
        bookings: {
          where: {
            bookingStatus: {
              in: ['DRIVER_ASSIGNED', 'IN_PROGRESS'],
            },
          },
        },
      },
    });

    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    if (driver.bookings.length > 0) {
      throw new BadRequestException(
        'Cannot delete driver with active bookings. Please reassign or complete bookings first.',
      );
    }

    await this.prisma.driverProfile.delete({
      where: { id },
    });

    return { message: 'Driver deleted successfully' };
  }

  async registerDriver(registerDriverDto: RegisterDriverDto) {
    const {
      email,
      password,
      name,
      phone,
      licenseNumber,
      licenseExpiryDate,
      insuranceExpiryDate,
    } = registerDriverDto;

    // 1. Check if email already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    // 2. Check if license number already exists
    const existingLicense = await this.prisma.driverProfile.findUnique({
      where: { licenseNumber },
    });

    if (existingLicense) {
      throw new ConflictException('License number already registered');
    }

    // 3. Validate expiry dates
    const licenseExpiry = new Date(licenseExpiryDate);
    const insuranceExpiry = new Date(insuranceExpiryDate);
    const now = new Date();

    if (licenseExpiry <= now) {
      throw new BadRequestException('License has expired or expires today');
    }

    if (insuranceExpiry <= now) {
      throw new BadRequestException('Insurance has expired or expires today');
    }

    // 4. Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 5. Create user and driver profile in transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Split name into firstName and lastName
      const nameParts = name.trim().split(' ');
      const firstName = nameParts[0];
      const lastName =
        nameParts.length > 1 ? nameParts.slice(1).join(' ') : nameParts[0];

      // Create user with DRIVER role
      const user = await tx.user.create({
        data: {
          email,
          name,
          firstName,
          lastName,
          phone,
          role: UserRole.DRIVER,
          emailVerified: true,
        },
      });

      // Create account with password
      await tx.account.create({
        data: {
          userId: user.id,
          accountId: email,
          providerId: 'credential',
          password: hashedPassword,
        },
      });

      // Create driver profile
      const driverProfile = await tx.driverProfile.create({
        data: {
          userId: user.id,
          licenseNumber,
          licenseExpiryDate: licenseExpiry,
          insuranceExpiryDate: insuranceExpiry,
          status: DriverStatus.AVAILABLE,
        },
      });

      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          phone: user.phone,
          role: user.role,
        },
        driverProfile: {
          id: driverProfile.id,
          licenseNumber: driverProfile.licenseNumber,
          licenseExpiryDate: driverProfile.licenseExpiryDate,
          insuranceExpiryDate: driverProfile.insuranceExpiryDate,
          status: driverProfile.status,
        },
      };
    });

    return result;
  }
}
