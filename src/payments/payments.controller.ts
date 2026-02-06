import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Headers,
  Req,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { CapturePaypalOrderDto } from './dto/capture-paypal-order.dto';
import { ChargeAccountDto } from './dto/charge-account.dto';
import { BetterAuthGuard } from '../auth/guards/better-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/guards/public.decorator';
import { UserRole } from '@prisma/client';

@Controller('payments')
@UseGuards(BetterAuthGuard, RolesGuard)
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  // Get payment configuration (public)
  @Get('config')
  @Public()
  async getConfig() {
    return this.paymentsService.getPaymentConfig();
  }

  /**
   * Get pending charge account payments (Admin only)
   */
  @Get('charge-accounts/pending')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  async getPendingChargeAccounts() {
    return this.paymentsService.getPendingChargeAccounts();
  }

  /**
   * Mark charge account payment as paid (Admin only)
   */
  @Patch(':id/mark-paid')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  async markChargeAccountPaid(
    @Param('id') paymentId: string,
    @Body() body: { notes?: string },
  ) {
    return this.paymentsService.markChargeAccountPaid(paymentId, body.notes);
  }

  // Create payment (public - for guest bookings)
  @Post()
  @Public()
  createPayment(@Body() dto: CreatePaymentDto) {
    return this.paymentsService.createPayment(dto);
  }

  // Get payment by ID (public - needed for payment page)
  @Get(':id')
  @Public()
  findOne(@Param('id') id: string) {
    return this.paymentsService.findOne(id);
  }

  // Get payment by booking ID (public)
  @Get('booking/:bookingId')
  @Public()
  findByBooking(@Param('bookingId') bookingId: string) {
    return this.paymentsService.findByBooking(bookingId);
  }

  // Process card payment with Square (public)
  @Post('process-card-payment')
  @Public()
  @HttpCode(HttpStatus.OK)
  processCardPayment(@Body() dto: { paymentId: string; sourceId: string }) {
    return this.paymentsService.processCardPayment(dto.paymentId, dto.sourceId);
  }

  // Create PayPal order (public)
  @Post(':id/paypal/create-order')
  @Public()
  @HttpCode(HttpStatus.OK)
  async createPaypalOrder(@Param('id') paymentId: string) {
    return this.paymentsService.createPaypalOrder(paymentId);
  }

  // Capture PayPal payment (public)
  @Post('paypal/capture')
  @Public()
  @HttpCode(HttpStatus.OK)
  async capturePaypalPayment(@Body() captureDto: CapturePaypalOrderDto) {
    return this.paymentsService.capturePaypalPayment(captureDto);
  }

  // Process "Charge My Account" for VIP (public)
  @Post(':id/charge-account')
  @Public()
  @HttpCode(HttpStatus.OK)
  async chargeAccount(
    @Param('id') paymentId: string,
    @Body() chargeAccountDto: ChargeAccountDto,
  ) {
    return this.paymentsService.processChargeAccount(
      paymentId,
      chargeAccountDto,
    );
  }

  // Square webhook (public - called by Square)
  @Post('webhook')
  @Public()
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Headers('x-square-signature') signature: string,
    @Req() req: RawBodyRequest<Request>,
  ) {
    return this.paymentsService.processWebhook(req.body, signature);
  }

  // Send payment link (public)
  @Post(':id/send-payment-link')
  @Public()
  async sendPaymentLink(
    @Param('id') id: string,
    @Body() body: { websiteUrl?: string },
  ) {
    return this.paymentsService.sendPaymentLink(id, body.websiteUrl);
  }

  // Get all payments (admin only)
  @Get()
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page?: number,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ) {
    return this.paymentsService.findAll(page, limit);
  }
}
