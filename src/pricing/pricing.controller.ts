import { Controller, Get, Post, Body, Patch, UseGuards } from '@nestjs/common';
import { PricingService } from './pricing.service';
import { CalculateQuoteDto } from './dto/calculate-quote.dto';
import { UpdatePricingSettingsDto } from './dto/update-pricing-settings.dto';
import { BetterAuthGuard } from '../auth/guards/better-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/guards/public.decorator';
import { UserRole } from '@prisma/client';

@Controller('pricing')
@UseGuards(BetterAuthGuard, RolesGuard)
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Public()
  @Post('calculate-quote')
  calculateQuote(@Body() dto: CalculateQuoteDto) {
    return this.pricingService.calculateQuote(dto);
  }

  @Get('settings')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  getSettings() {
    return this.pricingService.getSettings();
  }

  @Patch('settings')
  @Roles(UserRole.ADMIN)
  updateSettings(@Body() dto: UpdatePricingSettingsDto) {
    return this.pricingService.updateSettings(dto);
  }
}
