-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "isRoundTrip" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "linkedBookingId" TEXT,
ADD COLUMN     "tripLeg" TEXT;
