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
import { CreateEventSplitBookingDto } from './dto/create-event-split-booking.dto';
import { PricingService } from '../pricing/pricing.service';

@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly bookingsService: BookingsService,
    private readonly pricingService: PricingService,
  ) {}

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

  @Get('validate-flight')
  @Public()
  async validateFlight(@Query('flight') flight: string) {
    return this.bookingsService.validateFlight(flight);
  }

  @Get(':id/flight-status')
  @Public()
  async getFlightStatus(@Param('id') id: string) {
    return this.bookingsService.getFlightStatus(id);
  }

  // TEST ONLY — fire landed SMS for a booking without waiting for a real flight
  @Post(':id/test-landed-sms')
  @Public()
  async testLandedSms(@Param('id') id: string) {
    return this.bookingsService.testLandedSms(id);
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

  @Post('event-split/quote')
  async getEventSplitQuote(@Body() dto: CreateEventSplitBookingDto) {
    // Calculate distances using Google Maps API
    const leg1Distance = await this.bookingsService.calculateDistance(
      dto.leg1.pickup.address,
      dto.leg1.dropoff.address,
    );

    const leg2Distance = await this.bookingsService.calculateDistance(
      dto.leg2.pickup.address,
      dto.leg2.dropoff.address,
    );

    // Get pricing breakdown
    const pricing = this.pricingService.calculateEventSplitPrice(
      leg1Distance,
      leg2Distance,
      dto.vehicleType,
    );

    // Get venue meeting point
    const venue = this.pricingService.getVenueDetails(dto.venueId);

    return {
      success: true,
      data: {
        leg1: {
          pickup: dto.leg1.pickup.address,
          dropoff: dto.leg1.dropoff.address,
          scheduledTime: dto.leg1.scheduledTime,
          distance: leg1Distance,
          price: pricing.leg1.total,
        },
        leg2: {
          pickup: dto.leg2.pickup.address,
          dropoff: dto.leg2.dropoff.address,
          scheduledTime: dto.leg2.scheduledTime,
          distance: leg2Distance,
          basePrice: pricing.leg2.baseRate,
          eventPremium: pricing.leg2.eventPremium,
          overageCharge: pricing.leg2.overage,
          price: pricing.leg2.total,
          meetingPoint: venue?.meetingPoint || 'To be coordinated',
        },
        pricing: {
          subtotal: pricing.subtotal,
          gratuity: pricing.gratuity,
          bookingFee: pricing.bookingFee,
          total: pricing.grandTotal,
        },
        venue: venue,
        disclaimers: [
          'Event Premium included for return pickup',
          'Please Note: This is an estimate only. The final amount may differ based on actual route, wait times, tolls, and any additional services',
          'For stadium and concert pickups: Your chauffeur will meet you at the designated meeting point 2-3 blocks from the venue to avoid gridlock. You will receive a text 20 minutes before the event ends with exact location.',
        ],
      },
    };
  }

  @Public()
  @Post('event-split')
  async createEventSplitBooking(@Body() dto: CreateEventSplitBookingDto) {
    return this.bookingsService.createEventSplitBooking(dto);
  }
}
