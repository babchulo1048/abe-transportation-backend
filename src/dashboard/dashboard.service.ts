import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { DashboardStatsDto } from './dto/dashboard-stats.dto';

import {
  AnalyticsDto,
  RevenueDataPoint,
  TopVehicle,
  TopDriver,
  PeakHour,
} from './dto/analytics.dto';
@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async getDashboardStats(): Promise<DashboardStatsDto> {
    try {
      // Get total bookings count
      const totalBookings = await this.prisma.booking.count();

      // Get bookings by status
      const bookingsByStatus = await this.prisma.booking.groupBy({
        by: ['bookingStatus'],
        _count: true,
      });

      // Convert to object format
      const statusCounts = {
        pending: 0,
        assigned: 0,
        in_progress: 0,
        completed: 0,
        cancelled: 0,
      };

      bookingsByStatus.forEach((group) => {
        const status = String(group.bookingStatus).toLowerCase();
        if (status in statusCounts) {
          statusCounts[status] = group._count;
        }
      });

      // Get pending jobs (bookings without driver or status PENDING)
      const pendingJobs = await this.prisma.booking.count({
        where: {
          bookingStatus: 'PENDING_REVIEW',
        },
      });

      // Get driver statistics (using driverProfile model)
      const totalDrivers = await this.prisma.driverProfile.count();

      const availableDrivers = await this.prisma.driverProfile.count({
        where: {
          status: 'AVAILABLE',
        },
      });

      const onTripDrivers = await this.prisma.driverProfile.count({
        where: {
          status: 'ON_TRIP',
        },
      });

      const offlineDrivers = await this.prisma.driverProfile.count({
        where: {
          status: 'OFFLINE',
        },
      });

      // Get payment statistics
      const totalRevenue = await this.prisma.payment.aggregate({
        where: {
          status: 'PAID',
        },
        _sum: {
          amount: true,
        },
      });

      const paidPayments = await this.prisma.payment.count({
        where: {
          status: 'PAID',
        },
      });

      const unpaidPayments = await this.prisma.payment.count({
        where: {
          status: 'UNPAID',
        },
      });

      const failedPayments = await this.prisma.payment.count({
        where: {
          status: 'FAILED',
        },
      });

      const refundedPayments = await this.prisma.payment.count({
        where: {
          status: 'REFUNDED',
        },
      });

      const latestBookings = await this.prisma.booking.findMany({
        take: 5,
        orderBy: {
          createdAt: 'desc',
        },
        include: {
          user: {
            select: {
              name: true,
              email: true,
            },
          },
          driver: {
            select: {
              id: true,
              user: {
                select: {
                  name: true,
                },
              },
            },
          },
          vehicle: {
            select: {
              make: true,
              model: true,
              licensePlate: true,
            },
          },
        },
      });

      const revenueAmount = totalRevenue._sum.amount
        ? Number(totalRevenue._sum.amount)
        : 0;

      return {
        totalBookings,
        activeDrivers: availableDrivers,
        totalRevenue: revenueAmount,
        totalPayments:
          paidPayments + unpaidPayments + failedPayments + refundedPayments,
        pendingJobs,
        bookingsByStatus: {
          pending: statusCounts.pending,
          assigned: statusCounts.assigned,
          completed: statusCounts.completed,
          cancelled: statusCounts.cancelled,
        },
        drivers: {
          total: totalDrivers,
          available: availableDrivers,
          onTrip: onTripDrivers,
          offline: offlineDrivers,
        },
        payments: {
          totalRevenue: revenueAmount,
          paid: paidPayments,
          unpaid: unpaidPayments,
        },
        recentBookings: latestBookings.map((booking) => ({
          id: booking.id,
          confirmationId: booking.confirmationId,
          passengerName: booking.passengerName,
          passengerEmail: booking.passengerEmail,
          pickupAddress: booking.pickupAddress,
          dropoffAddress: booking.dropoffAddress,
          pickupDateTime: booking.pickupDateTime.toISOString(),
          bookingStatus: booking.bookingStatus,
          estimatedTotal: booking.estimatedTotal?.toString() || '0',
          finalQuoteAmount: booking.finalQuoteAmount?.toString() || null,
          type: booking.type || 'AIRPORT_TRANSFER', // Provide default value
          createdAt: booking.createdAt.toISOString(),
        })),
      };
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
      throw error;
    }
  }

  async getAnalytics(from?: Date, to?: Date): Promise<AnalyticsDto> {
    try {
      // Default to last 30 days if no range provided
      const endDate = to || new Date();
      const startDate =
        from || new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

      console.log('📊 [ANALYTICS] Date range:', {
        from: startDate,
        to: endDate,
      });

      // Get total bookings in range
      const totalBookings = await this.prisma.booking.count({
        where: {
          createdAt: {
            gte: startDate,
            lte: endDate,
          },
        },
      });

      // Get bookings by status in range
      const bookingsByStatus = await this.prisma.booking.groupBy({
        by: ['bookingStatus'],
        where: {
          createdAt: {
            gte: startDate,
            lte: endDate,
          },
        },
        _count: true,
      });

      const statusCounts = {
        pending: 0,
        assigned: 0,
        completed: 0,
        cancelled: 0,
      };

      bookingsByStatus.forEach((group) => {
        const status = String(group.bookingStatus).toLowerCase();
        if (status in statusCounts) {
          statusCounts[status] = group._count;
        }
      });

      // Get pending jobs
      const pendingJobs = await this.prisma.booking.count({
        where: {
          bookingStatus: 'PENDING_REVIEW',
          createdAt: {
            gte: startDate,
            lte: endDate,
          },
        },
      });

      // Get payment statistics in range
      const paymentsInRange = await this.prisma.payment.findMany({
        where: {
          createdAt: {
            gte: startDate,
            lte: endDate,
          },
        },
        select: {
          amount: true,
          status: true,
        },
      });

      const totalRevenue = paymentsInRange
        .filter((p) => p.status === 'PAID')
        .reduce((sum, p) => sum + Number(p.amount), 0);

      const paidCount = paymentsInRange.filter(
        (p) => p.status === 'PAID',
      ).length;
      const unpaidCount = paymentsInRange.filter(
        (p) => p.status === 'UNPAID',
      ).length;
      const failedCount = paymentsInRange.filter(
        (p) => p.status === 'FAILED',
      ).length;
      const refundedCount = paymentsInRange.filter(
        (p) => p.status === 'REFUNDED',
      ).length;

      // Calculate average booking value
      const averageBookingValue =
        totalBookings > 0
          ? Math.round((totalRevenue / totalBookings) * 100) / 100
          : 0;

      // Calculate completion rate (rounded to 1 decimal)
      const completedBookings = statusCounts.completed;
      const completionRate =
        totalBookings > 0
          ? Math.round((completedBookings / totalBookings) * 1000) / 10
          : 0;
      // Get revenue over time (daily breakdown)
      const revenueOverTime = await this.getRevenueOverTime(startDate, endDate);

      // Get top vehicles
      const topVehicles = await this.getTopVehicles(startDate, endDate);

      // Get top drivers
      const topDrivers = await this.getTopDrivers(startDate, endDate);

      // Get peak hours
      const peakHours = await this.getPeakHours(startDate, endDate);

      return {
        totalRevenue: Math.round(totalRevenue * 100) / 100, // Round to 2 decimals
        averageBookingValue,
        completionRate,
        totalBookings,
        pendingJobs,
        bookingsByStatus: {
          pending: statusCounts.pending || 0,
          assigned: statusCounts.assigned || 0,
          completed: statusCounts.completed || 0,
          cancelled: statusCounts.cancelled || 0,
        },
        payments: {
          paid: paidCount,
          unpaid: unpaidCount,
          failed: failedCount,
          refunded: refundedCount,
        },
        revenueOverTime,
        topVehicles,
        topDrivers,
        peakHours,
      };
    } catch (error) {
      console.error('Error fetching analytics:', error);
      throw error;
    }
  }

  private async getRevenueOverTime(
    from: Date,
    to: Date,
  ): Promise<RevenueDataPoint[]> {
    // Get all bookings with payments in the range
    const bookingsWithPayments = await this.prisma.booking.findMany({
      where: {
        createdAt: {
          gte: from,
          lte: to,
        },
      },
      include: {
        payment: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    // Group by date
    const revenueMap = new Map<string, { revenue: number; bookings: number }>();

    bookingsWithPayments.forEach((booking) => {
      const dateStr = booking.createdAt.toISOString().split('T')[0];
      const current = revenueMap.get(dateStr) || { revenue: 0, bookings: 0 };

      current.bookings += 1;
      if (booking.payment && booking.payment.status === 'PAID') {
        current.revenue += Number(booking.payment.amount);
      }

      revenueMap.set(dateStr, current);
    });

    // Convert to array and sort
    return Array.from(revenueMap.entries())
      .map(([date, data]) => ({
        date,
        revenue: Math.round(data.revenue * 100) / 100,
        bookings: data.bookings,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  private async getTopVehicles(from: Date, to: Date): Promise<TopVehicle[]> {
    console.log('🚗 [TOP VEHICLES] Fetching top vehicles from', from, 'to', to);
    const vehicleBookings = await this.prisma.booking.groupBy({
      by: ['vehicleId'],
      where: {
        vehicleId: { not: null },
        createdAt: {
          gte: from,
          lte: to,
        },
      },
      _count: true,
      orderBy: {
        _count: {
          vehicleId: 'desc',
        },
      },
      take: 5,
    });
    console.log('🚗 [TOP VEHICLES] Found', vehicleBookings.length, 'vehicles');

    const topVehicles = await Promise.all(
      vehicleBookings.map(async (vb) => {
        const vehicle = await this.prisma.vehicle.findUnique({
          where: { id: vb.vehicleId! },
        });

        const revenue = await this.prisma.payment.aggregate({
          where: {
            booking: {
              vehicleId: vb.vehicleId,
              createdAt: {
                gte: from,
                lte: to,
              },
            },
            status: 'PAID',
          },
          _sum: {
            amount: true,
          },
        });

        return {
          id: vehicle!.id,
          make: vehicle!.make,
          model: vehicle!.model,
          licensePlate: vehicle!.licensePlate,
          bookings: vb._count,
          revenue: revenue._sum.amount ? Number(revenue._sum.amount) : 0,
        };
      }),
    );

    return topVehicles;
  }

  private async getTopDrivers(from: Date, to: Date): Promise<TopDriver[]> {
    console.log('👨‍✈️ [TOP DRIVERS] Fetching top drivers from', from, 'to', to);
    const driverBookings = await this.prisma.booking.groupBy({
      by: ['driverId'],
      where: {
        driverId: { not: null },
        createdAt: {
          gte: from,
          lte: to,
        },
      },
      _count: true,
      orderBy: {
        _count: {
          driverId: 'desc',
        },
      },
      take: 5,
    });

    console.log('👨‍✈️ [TOP DRIVERS] Found', driverBookings.length, 'drivers');

    const topDrivers = await Promise.all(
      driverBookings.map(async (db) => {
        const driver = await this.prisma.driverProfile.findUnique({
          where: { id: db.driverId! },
          include: { user: true },
        });

        const revenue = await this.prisma.payment.aggregate({
          where: {
            booking: {
              driverId: db.driverId,
              createdAt: {
                gte: from,
                lte: to,
              },
            },
            status: 'PAID',
          },
          _sum: {
            amount: true,
          },
        });

        return {
          id: driver!.id,
          name: driver!?.user?.name || 'Unknown',
          bookings: db._count,
          revenue: revenue._sum.amount ? Number(revenue._sum.amount) : 0,
        };
      }),
    );

    return topDrivers;
  }

  private async getPeakHours(from: Date, to: Date): Promise<PeakHour[]> {
    console.log('⏰ [PEAK HOURS] Fetching peak hours from', from, 'to', to);
    const bookings = await this.prisma.booking.findMany({
      where: {
        createdAt: {
          gte: from,
          lte: to,
        },
      },
      select: {
        pickupDateTime: true,
      },
    });
    console.log(
      '⏰ [PEAK HOURS] Found',
      bookings.length,
      'bookings for hour analysis',
    );

    const hourCounts = new Map<number, number>();

    bookings.forEach((booking) => {
      const hour = new Date(booking.pickupDateTime).getHours();
      hourCounts.set(hour, (hourCounts.get(hour) || 0) + 1);
    });

    return Array.from(hourCounts.entries())
      .map(([hour, bookings]) => ({ hour, bookings }))
      .sort((a, b) => b.bookings - a.bookings)
      .slice(0, 12); // Top 12 hours
  }
}
