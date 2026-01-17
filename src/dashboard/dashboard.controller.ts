import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { BetterAuthGuard } from '../auth/guards/better-auth.guard';
import { DashboardStatsDto } from './dto/dashboard-stats.dto';
import { AnalyticsDto } from './dto/analytics.dto';

@Controller('dashboard')
@UseGuards(BetterAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('stats')
  async getStats(): Promise<DashboardStatsDto> {
    return this.dashboardService.getDashboardStats();
  }

  @Get('analytics')
  async getAnalytics(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<AnalyticsDto> {
    const fromDate = from ? new Date(from) : undefined;
    const toDate = to ? new Date(to) : undefined;

    return this.dashboardService.getAnalytics(fromDate, toDate);
  }
}
