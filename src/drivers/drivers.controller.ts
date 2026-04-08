import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  ParseIntPipe,
  UseGuards,
  UseInterceptors,
  UploadedFiles,
} from '@nestjs/common';
import { DriversService } from './drivers.service';
import { CreateDriverDto } from './dto/create-driver.dto';
import { UpdateDriverDto } from './dto/update-driver.dto';
import { UpdateDriverStatusDto } from './dto/update-driver-status.dto';
import { BetterAuthGuard } from '../auth/guards/better-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole, DriverStatus } from '@prisma/client';
import type { UserPayload } from '../common/types/user-payload.type';
import { DriverStatsDto } from './dto/driver-stats.dto';
import { RegisterDriverDto } from './dto/register-driver.dto';
import { RegisterChauffeurDto } from './dto/register-chauffeur.dto';
import { ChauffeurDocsInterceptor } from './interceptors/chauffeur-docs.interceptor';

@Controller('drivers')
@UseGuards(BetterAuthGuard, RolesGuard)
export class DriversController {
  constructor(private readonly driversService: DriversService) {}

  // Add this endpoint after the existing @Post() endpoint
  @Post('register')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  registerDriver(@Body() registerDriverDto: RegisterDriverDto) {
    return this.driversService.registerDriver(registerDriverDto);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  create(@Body() createDriverDto: CreateDriverDto) {
    return this.driversService.create(createDriverDto);
  }

  /**
   * Get current driver's profile
   * Route: GET /drivers/me
   * Auth: Driver only (token-based)
   */
  @Get('me')
  @Roles(UserRole.DRIVER)
  getMyProfile(@CurrentUser() user: UserPayload) {
    console.log('📊 [DRIVERS/ME] Getting profile for driver:', user.id);
    return this.driversService.getMyProfile(user.id);
  }

  /**
   * Get current driver's statistics and bookings
   * Route: GET /drivers/me/stats
   * Auth: Driver only (token-based)
   */
  @Get('me/stats')
  @Roles(UserRole.DRIVER)
  getMyStats(@CurrentUser() user: UserPayload): Promise<DriverStatsDto> {
    console.log('📊 [DRIVERS/ME/STATS] Getting stats for driver:', user.id);
    return this.driversService.getMyStats(user.id);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page?: number,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
    @Query('status') status?: DriverStatus,
  ) {
    return this.driversService.findAll(page, limit, status);
  }

  @Get('available')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  findAvailable() {
    return this.driversService.findAvailable();
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.DRIVER)
  findOne(@Param('id') id: string) {
    return this.driversService.findOne(id);
  }

  @Post('chauffeur/register')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @UseInterceptors(ChauffeurDocsInterceptor)
  async registerChauffeur(
    @Body() dto: RegisterChauffeurDto,
    @UploadedFiles()
    files: {
      vehicleImage?: Express.Multer.File[];
      insuranceCert?: Express.Multer.File[];
      portPermit?: Express.Multer.File[];
      forHirePermit?: Express.Multer.File[];
      limoCredentials?: Express.Multer.File[];
    },
  ) {
    return this.driversService.registerChauffeur(dto, files);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  update(@Param('id') id: string, @Body() updateDriverDto: UpdateDriverDto) {
    return this.driversService.update(id, updateDriverDto);
  }

  @Patch(':id/status')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.DRIVER)
  updateStatus(
    @Param('id') id: string,
    @Body() updateStatusDto: UpdateDriverStatusDto,
    @CurrentUser() user: UserPayload,
  ) {
    // Drivers can only update their own status
    // Admins/Supervisors can update any driver's status
    // This validation can be added in the service layer if needed
    return this.driversService.updateStatus(id, updateStatusDto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.driversService.remove(id);
  }
}
