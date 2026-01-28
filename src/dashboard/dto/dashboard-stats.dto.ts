export interface LatestBooking {
  id: string;
  confirmationId: string;
  passengerName: string;
  passengerEmail: string | null;
  pickupAddress: string;
  dropoffAddress: string | null;
  pickupDateTime: string;
  bookingStatus: string;
  estimatedTotal: string;
  finalQuoteAmount: string | null;
  type: string | null; // Changed from string to string | null
  createdAt: string;
}

export class DashboardStatsDto {
  totalBookings: number;
  activeDrivers: number;
  totalRevenue: number;
  totalPayments: number;
  pendingJobs: number;

  bookingsByStatus: {
    pending: number;
    assigned: number;
    completed: number;
    cancelled: number;
  };

  drivers: {
    total: number;
    available: number;
    onTrip: number;
    offline: number;
  };

  payments: {
    totalRevenue: number;
    paid: number;
    unpaid: number;
  };

  recentBookings: LatestBooking[];
}
