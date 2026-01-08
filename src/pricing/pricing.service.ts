import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { DistanceService } from './distance.service';
import { CalculateQuoteDto } from './dto/calculate-quote.dto';
import { UpdatePricingSettingsDto } from './dto/update-pricing-settings.dto';
import { BookingType } from '@prisma/client';

@Injectable()
export class PricingService {
  constructor(
    private prisma: PrismaService,
    private distanceService: DistanceService,
  ) {}

  async calculateQuote(dto: CalculateQuoteDto) {
    const settings = await this.getOrCreateSettings();

    if (dto.type === BookingType.AIRPORT_TRANSFER) {
      return this.calculateAirportTransferQuote(
        dto.pickupAddress!,
        dto.dropoffAddress!,
        settings,
      );
    } else {
      return this.calculateHourlyCharterQuote(dto.hours!, settings);
    }
  }

  private async calculateAirportTransferQuote(
    pickupAddress: string,
    dropoffAddress: string,
    settings: any,
  ) {
    // Get distance from Google Maps or simulator
    const distance = await this.distanceService.calculateDistance(
      pickupAddress,
      dropoffAddress,
    );

    const baseFare = settings.baseFare;
    const perMileRate = settings.perMileRate;
    const distanceCost = distance * perMileRate;
    const totalFare = baseFare + distanceCost;

    return {
      type: BookingType.AIRPORT_TRANSFER,
      pickupAddress,
      dropoffAddress,
      distance,
      baseFare,
      perMileRate,
      distanceCost: Math.round(distanceCost * 100) / 100,
      totalFare: Math.round(totalFare * 100) / 100,
      breakdown: {
        baseFare: `$${baseFare.toFixed(2)}`,
        distance: `${distance} miles × $${perMileRate.toFixed(2)}/mile = $${distanceCost.toFixed(2)}`,
        total: `$${totalFare.toFixed(2)}`,
      },
    };
  }

  private calculateHourlyCharterQuote(requestedHours: number, settings: any) {
    const hourlyRate = settings.hourlyRate;
    const minimumHours = settings.minimumHours;
    const actualHours = Math.max(requestedHours, minimumHours);
    const totalFare = actualHours * hourlyRate;

    return {
      type: BookingType.HOURLY_CHARTER,
      requestedHours,
      minimumHours,
      actualHours,
      hourlyRate,
      totalFare: Math.round(totalFare * 100) / 100,
      breakdown: {
        calculation: `${actualHours} hours × $${hourlyRate.toFixed(2)}/hour = $${totalFare.toFixed(2)}`,
        note:
          requestedHours < minimumHours
            ? `Minimum ${minimumHours} hours applied`
            : null,
      },
    };
  }

  async getSettings() {
    const settings = await this.getOrCreateSettings();
    return settings;
  }

  async updateSettings(dto: UpdatePricingSettingsDto) {
    const settings = await this.getOrCreateSettings();

    const updated = await this.prisma.pricingSettings.update({
      where: { id: settings.id },
      data: dto,
    });

    return updated;
  }

  private async getOrCreateSettings() {
    let settings = await this.prisma.pricingSettings.findFirst();

    if (!settings) {
      settings = await this.prisma.pricingSettings.create({
        data: {}, // Uses defaults from schema
      });
    }

    return settings;
  }
}
