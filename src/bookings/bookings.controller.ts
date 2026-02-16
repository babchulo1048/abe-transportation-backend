import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  ParseIntPipe,
} from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { AssignDriverDto } from './dto/assign-driver.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/guards/public.decorator';
import { UserRole } from '@prisma/client';
import type { UserPayload } from '../common/types/user-payload.type';
import { CreateBookingRequestDto } from './dto/create-booking-request.dto';
import { BetterAuthGuard } from '../auth/guards/better-auth.guard';

import { RolesGuard } from '../auth/guards/roles.guard'; // 🆕 ADD
import { Roles } from '../auth/decorators/roles.decorator'; // 🆕 ADD (if not already imported)

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post('request')
  @Public() // Allow guest access
  async createBookingRequest(
    @Body() createBookingDto: CreateBookingRequestDto,
  ) {
    return this.bookingsService.createBookingRequest(createBookingDto);
  }

  @Get()
  findAll(
    @CurrentUser() user: UserPayload,
    @Query('page', new ParseIntPipe({ optional: true })) page?: number,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ) {
    return this.bookingsService.findAll(user.id, user.role, page, limit);
  }

  // 🆕 Get bookings needing admin approval
  @Get('pending-admin-approval')
  @Roles(UserRole.ADMIN)
  async getPendingAdminApproval() {
    return this.bookingsService.findNeedingApproval();
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: UserPayload) {
    return this.bookingsService.findOne(id, user.id, user.role);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateBookingDto: UpdateBookingDto,
    @CurrentUser() user: UserPayload,
  ) {
    return this.bookingsService.update(
      id,
      updateBookingDto,
      user.id,
      user.role,
    );
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.bookingsService.remove(id);
  }

  @Post(':id/assign-driver')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  assignDriver(
    @Param('id') id: string,
    @Body() assignDriverDto: AssignDriverDto,
  ) {
    return this.bookingsService.assignDriver(id, assignDriverDto);
  }

  @Post(':id/cancel')
  @Public() // Allow guests to cancel their bookings
  cancelBooking(@Param('id') id: string) {
    return this.bookingsService.cancelBooking(id);
  }

  // NEW ENDPOINT: Admin sends quote to customer
  @Post(':id/send-quote')
  @Roles(UserRole.ADMIN, UserRole.ADMIN)
  async sendQuote(
    @Param('id') id: string,
    @Body() body: { finalQuoteAmount: number; adminNotes?: string },
    @CurrentUser() user: UserPayload,
  ) {
    return this.bookingsService.sendQuoteToCustomer(
      id,
      body.finalQuoteAmount,
      user.id,
      body.adminNotes,
    );
  }

  // NEW ENDPOINT: Customer approves quote
  @Post(':id/approve-quote')
  @Public()
  async approveQuote(@Param('id') id: string) {
    return this.bookingsService.approveQuote(id);
  }

  // NEW ENDPOINT: Get bookings by status
  @Get('by-status/:status')
  @Roles(UserRole.ADMIN, UserRole.ADMIN)
  async getBookingsByStatus(@Param('status') status: string) {
    return this.bookingsService.findByStatus(status);
  }

  // 🆕 Approve FBO booking
  @Patch(':id/approve-fbo')
  @Roles(UserRole.ADMIN)
  async approveFBOBooking(@Param('id') id: string, @Req() req) {
    return this.bookingsService.approveFBOBooking(id, req.user.id);
  }

  // 🆕 Reject FBO booking
  @Patch(':id/reject-fbo')
  @Roles(UserRole.ADMIN)
  async rejectFBOBooking(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @Req() req,
  ) {
    return this.bookingsService.rejectFBOBooking(id, req.user.id, reason);
  }
}
