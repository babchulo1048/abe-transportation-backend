import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  ParseIntPipe,
  UseGuards,
  Headers,
  Req,
} from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { BetterAuthGuard } from '../auth/guards/better-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/guards/public.decorator';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';

@Controller('payments')
@UseGuards(BetterAuthGuard, RolesGuard)
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('create-payment')
  @Public() // Allow guest payments
  createPayment(@Body() dto: CreatePaymentDto) {
    return this.paymentsService.createPayment(dto);
  }

  @Public()
  @Post('webhook')
  async handleWebhook(
    @Req() req: Request,
    @Headers('x-square-signature') signature: string,
  ) {
    return this.paymentsService.processWebhook(req.body, signature);
  }

  @Post('process-card-payment')
  @Public() // Allow guest payments
  processCardPayment(@Body() dto: { paymentId: string; sourceId: string }) {
    return this.paymentsService.processCardPayment(dto.paymentId, dto.sourceId);
  }

  @Get('config')
  @Public()
  getConfig() {
    return {
      applicationId: this.paymentsService.getSquareApplicationId(),
      locationId: this.paymentsService.getSquareLocationId(),
    };
  }

  @Get('booking/:bookingId')
  @Public() // Allow checking payment status with confirmation ID
  findByBooking(@Param('bookingId') bookingId: string) {
    return this.paymentsService.findByBooking(bookingId);
  }

  @Public()
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.paymentsService.findOne(id);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page?: number,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ) {
    return this.paymentsService.findAll(page, limit);
  }

  @Public()
  @Post(':id/send-payment-link')
  async sendPaymentLink(
    @Param('id') id: string,
    @Body() body: { websiteUrl?: string },
  ) {
    return this.paymentsService.sendPaymentLink(id, body.websiteUrl);
  }
}
