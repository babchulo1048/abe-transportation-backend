-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "eventPremium" DOUBLE PRECISION,
ADD COLUMN     "leg1Distance" DOUBLE PRECISION,
ADD COLUMN     "leg1Price" DOUBLE PRECISION,
ADD COLUMN     "leg2Data" JSONB,
ADD COLUMN     "leg2Distance" DOUBLE PRECISION,
ADD COLUMN     "leg2Price" DOUBLE PRECISION,
ADD COLUMN     "meetingPoint" TEXT,
ADD COLUMN     "venueId" TEXT,
ADD COLUMN     "venueName" TEXT;
