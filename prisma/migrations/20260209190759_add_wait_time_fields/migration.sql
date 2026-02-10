-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "waitTimeFee" DECIMAL(10,2) DEFAULT 0.00,
ADD COLUMN     "waitTimeMinutes" INTEGER DEFAULT 0;
