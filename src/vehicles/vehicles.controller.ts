import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Req,
  Query,
} from '@nestjs/common';
import { VehiclesService } from './vehicles.service';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { UpdateVehicleDto } from './dto/update-vehicle.dto';
import { BetterAuthGuard } from '../auth/guards/better-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/guards/public.decorator';
import { UserRole } from '@prisma/client';
import { vehicleImageInterceptor } from './interceptors/vehicle-image.interceptor';
import type { Request } from 'express';

@Controller('vehicles')
@UseGuards(BetterAuthGuard, RolesGuard)
export class VehiclesController {
  constructor(private readonly vehiclesService: VehiclesService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  @UseInterceptors(vehicleImageInterceptor)
  create(
    @Body() createVehicleDto: CreateVehicleDto,
    @UploadedFile() image?: Express.Multer.File,
    @Req() req?: Request,
  ) {
    return this.vehiclesService.create(createVehicleDto, image, req);
  }

  @Get()
  @Public()
  findAll(@Req() req: Request) {
    return this.vehiclesService.findAll(req);
  }

  @Get('available')
  @Public()
  findAvailable(@Req() req: Request) {
    return this.vehiclesService.findAvailable(req);
  }

  @Get('filtered')
  @Public()
  async findFiltered(
    @Query('passengers') passengers?: string,
    @Query('luggage') luggage?: string,
    @Req() req?: Request,
  ) {
    const passengerCount = passengers ? parseInt(passengers, 10) : undefined;
    const luggageCount = luggage ? parseInt(luggage, 10) : undefined;
    return this.vehiclesService.findFiltered(passengerCount, luggageCount, req);
  }

  @Get(':id')
  @Public()
  findOne(@Param('id') id: string, @Req() req: Request) {
    return this.vehiclesService.findOne(id, req);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @UseInterceptors(vehicleImageInterceptor)
  update(
    @Param('id') id: string,
    @Body() updateVehicleDto: UpdateVehicleDto,
    @UploadedFile() image?: Express.Multer.File,
    @Req() req?: Request,
  ) {
    return this.vehiclesService.update(id, updateVehicleDto, image, req);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.vehiclesService.remove(id);
  }
}
