import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { UpdateVehicleDto } from './dto/update-vehicle.dto';
import { VehicleStatus } from '@prisma/client';
import type { Request } from 'express';
import { unlink } from 'fs/promises';
import { join } from 'path';
import {
  VEHICLE_PASSENGER_CAPACITY,
  VEHICLE_LUGGAGE_CAPACITY,
  MAX_LUGGAGE_LIMIT,
  CAPACITY_ERROR_MESSAGES,
  getAvailableVehiclesForCapacity,
} from '../common/constants/vehicle-capacity.constants';

@Injectable()
export class VehiclesService {
  constructor(private prisma: PrismaService) {}

  // Helper to build full image URL
  private buildImageUrl(
    imageFilename: string | null,
    req: Request,
  ): string | null {
    if (!imageFilename) return null;
    const protocol = req.protocol;
    const host = req.get('host');
    return `${protocol}://${host}/uploads/vehicles/${imageFilename}`;
  }

  // Helper to add image URL to vehicle object
  private addImageUrlToVehicle(vehicle: any, req: Request) {
    return {
      ...vehicle,
      imageUrl: this.buildImageUrl(vehicle.imageFilename, req),
    };
  }

  async create(
    createVehicleDto: CreateVehicleDto,
    image?: Express.Multer.File,
    req?: Request,
  ) {
    const vehicleData: any = {
      ...createVehicleDto,
      imageFilename: image ? image.filename : null,
    };

    const vehicle = await this.prisma.vehicle.create({
      data: vehicleData,
    });

    if (!req) {
      return { ...vehicle, imageUrl: null };
    }

    return this.addImageUrlToVehicle(vehicle, req);
  }

  async findAll(req: Request) {
    const vehicles = await this.prisma.vehicle.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return vehicles.map((vehicle) => this.addImageUrlToVehicle(vehicle, req));
  }

  async findAvailable(req: Request) {
    // Only return vehicles that are ACTIVE (not IN_USE, INACTIVE, or MAINTENANCE)
    const vehicles = await this.prisma.vehicle.findMany({
      where: {
        status: VehicleStatus.ACTIVE,
        // Exclude vehicles currently assigned to active bookings
      },
      orderBy: { capacity: 'asc' },
    });

    return vehicles.map((vehicle) => this.addImageUrlToVehicle(vehicle, req));
  }

  async findOne(id: string, req: Request) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
    });

    if (!vehicle) {
      throw new NotFoundException(`Vehicle with ID ${id} not found`);
    }

    return this.addImageUrlToVehicle(vehicle, req);
  }

  async findFiltered(
    passengerCount?: number,
    luggageCount?: number,
    req?: Request,
  ) {
    // Hard stop for 20+ luggage
    if (luggageCount && luggageCount > MAX_LUGGAGE_LIMIT) {
      return {
        error: true,
        message: CAPACITY_ERROR_MESSAGES.LUGGAGE_HARD_STOP,
        vehicles: [],
        availableTypes: [],
      };
    }

    // Get vehicle types that can accommodate the counts
    const availableTypes = getAvailableVehiclesForCapacity(
      passengerCount,
      luggageCount,
    );

    // If no vehicles can accommodate, return empty with message
    if (availableTypes.length === 0) {
      return {
        error: true,
        message:
          'No vehicles available for the requested passenger and luggage count.',
        vehicles: [],
        availableTypes: [],
      };
    }

    // Get active vehicles (in a real system, you might also filter by vehicle type in DB)
    const vehicles = await this.prisma.vehicle.findMany({
      where: {
        status: 'ACTIVE',
      },
      orderBy: { capacity: 'asc' },
    });

    // Add capacity info to each vehicle
    const vehiclesWithCapacity = vehicles.map((vehicle) => {
      const vehicleType = this.inferVehicleType(vehicle.capacity);
      const isAvailable = availableTypes.includes(vehicleType);

      return {
        ...vehicle,
        imageUrl: req ? this.buildImageUrl(vehicle.imageFilename, req) : null,
        vehicleType,
        maxPassengers:
          VEHICLE_PASSENGER_CAPACITY[vehicleType] || vehicle.capacity,
        maxLuggage: VEHICLE_LUGGAGE_CAPACITY[vehicleType] || 3,
        isAvailable,
        capacityDisplay: `${VEHICLE_PASSENGER_CAPACITY[vehicleType] || vehicle.capacity} Passengers | ${VEHICLE_LUGGAGE_CAPACITY[vehicleType] || 3} Bags`,
      };
    });

    return {
      error: false,
      vehicles: vehiclesWithCapacity,
      availableTypes,
      capacityLimits: {
        SEDAN: { passengers: 3, luggage: 3 },
        SUV: { passengers: 6, luggage: 7 },
        VAN_10: { passengers: 10, luggage: 10 },
        VAN_14: { passengers: 14, luggage: 20 },
      },
    };
  }

  /**
   * Infer vehicle type from capacity
   */
  private inferVehicleType(capacity: number): string {
    if (capacity <= 3) return 'SEDAN';
    if (capacity <= 6) return 'SUV';
    if (capacity <= 10) return 'VAN_10';
    return 'VAN_14';
  }

  async update(
    id: string,
    updateVehicleDto: UpdateVehicleDto,
    image?: Express.Multer.File,
    req?: Request,
  ) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
    });

    if (!vehicle) {
      throw new NotFoundException(`Vehicle with ID ${id} not found`);
    }

    // If new image uploaded, delete old one
    if (image && vehicle.imageFilename) {
      try {
        await unlink(join('uploads', 'vehicles', vehicle.imageFilename));
      } catch (error) {
        console.error('Error deleting old image:', error);
      }
    }

    const updateData: any = {
      ...updateVehicleDto,
    };

    if (image) {
      updateData.imageFilename = image.filename;
    }

    const updatedVehicle = await this.prisma.vehicle.update({
      where: { id },
      data: updateData,
    });

    if (!req) {
      return { ...updatedVehicle, imageUrl: null };
    }

    return this.addImageUrlToVehicle(updatedVehicle, req);
  }

  async remove(id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
    });

    if (!vehicle) {
      throw new NotFoundException(`Vehicle with ID ${id} not found`);
    }

    // Delete image file if exists
    if (vehicle.imageFilename) {
      try {
        await unlink(join('uploads', 'vehicles', vehicle.imageFilename));
      } catch (error) {
        console.error('Error deleting image:', error);
      }
    }

    await this.prisma.vehicle.delete({
      where: { id },
    });

    return { message: 'Vehicle deleted successfully' };
  }
}
