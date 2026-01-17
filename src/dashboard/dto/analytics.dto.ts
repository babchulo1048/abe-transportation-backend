export class RevenueDataPoint {
  date: string;
  revenue: number;
  bookings: number;
}

export class TopVehicle {
  id: string;
  make: string;
  model: string;
  licensePlate: string;
  bookings: number;
  revenue: number;
}

export class TopDriver {
  id: string;
  name: string;
  bookings: number;
  revenue: number;
  rating?: number;
}

export class PeakHour {
  hour: number;
  bookings: number;
}

export class AnalyticsDto {
  totalRevenue: number;
  averageBookingValue: number;
  completionRate: number;
  totalBookings: number;
  pendingJobs: number;
  bookingsByStatus: {
    pending: number;
    assigned: number;
    completed: number;
    cancelled: number;
  };
  payments: {
    paid: number;
    unpaid: number;
    failed: number;
    refunded: number;
  };
  revenueOverTime: RevenueDataPoint[];
  topVehicles: TopVehicle[];
  topDrivers: TopDriver[];
  peakHours: PeakHour[];
}
