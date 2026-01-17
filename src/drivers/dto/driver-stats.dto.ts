export class DriverStatsDto {
  // Driver Profile
  profile: {
    id: string;
    userId: string;
    licenseNumber: string;
    licenseExpiryDate: Date;
    insuranceExpiryDate: Date;
    status: string;
    user: {
      id: string;
      name: string;
      email: string;
      phone: string | null;
    };
  };

  // Today's Statistics
  todayBookings: number;
  completedToday: number;
  todayEarnings: number;

  // Overall Statistics
  totalBookings: number;
  completedBookings: number;
  totalEarnings: number;
  completionRate: number;

  // Current Bookings
  pendingAssignments: any[]; // Bookings available to accept
  activeBookings: any[]; // Bookings assigned to driver (ASSIGNED or IN_PROGRESS)
}
