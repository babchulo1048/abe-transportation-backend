export class LatestBooking {
  id: string;
  confirmationId: string;
  passengerName: string;
  passengerEmail: string | null; // ← Changed to allow null
  pickupAddress: string;
  dropoffAddress: string | null;
  pickupDateTime: string;
  status: string;
  type: string;
  customerName: string | null;
  driverName: string | null;
  vehicle: string | null;
  createdAt: string;
}

export class DashboardStatsDto {
  totalBookings: number;
  activeDrivers: number;
  totalRevenue: number;
  pendingJobs: number;
  bookingsByStatus: {
    pending: number;
    assigned: number;
    in_progress: number;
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
    paid: number;
    unpaid: number;
    failed: number;
    refunded: number;
  };
  latestBookings: LatestBooking[];
}
