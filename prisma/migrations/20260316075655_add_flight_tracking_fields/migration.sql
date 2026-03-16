-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "flightDelayMinutes" INTEGER,
ADD COLUMN     "flightEstimatedArrival" TEXT,
ADD COLUMN     "flightGate" TEXT,
ADD COLUMN     "flightScheduledArrival" TEXT,
ADD COLUMN     "flightStatus" TEXT;
