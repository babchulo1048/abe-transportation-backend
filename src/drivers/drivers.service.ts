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

@Injectable()
export class DriversService {
  constructor(private prisma: PrismaService) {}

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
        status: DriverStatus.AVAILABLE, // Default status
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
          bookings: {
            where: {
              status: {
                in: ['ASSIGNED', 'EN_ROUTE'],
              },
            },
            select: {
              id: true,
              confirmationId: true,
              status: true,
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
            status: {
              in: ['ASSIGNED', 'EN_ROUTE'],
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

    // Check if license or insurance is expired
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
            status: {
              in: ['ASSIGNED', 'EN_ROUTE'],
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

    // Validate expiry dates if provided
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

    // Don't allow manual change to ON_TRIP (only through booking assignment)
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
            status: {
              in: ['ASSIGNED', 'EN_ROUTE'],
            },
          },
        },
      },
    });

    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    // Don't allow deletion if driver has active bookings
    if (driver.bookings.length > 0) {
      throw new BadRequestException(
        'Cannot delete driver with active bookings. Please reassign or complete bookings first.',
      );
    }

    await this.prisma.driverProfile.delete({
      where: { id },
    });

    return { message: 'Driver profile deleted successfully' };
  }
}
