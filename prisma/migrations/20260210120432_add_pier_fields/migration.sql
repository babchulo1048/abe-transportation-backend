-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "pierDropoff" TEXT,
ADD COLUMN     "pierPickup" TEXT,
ADD COLUMN     "pierSurcharge" DECIMAL(10,2) DEFAULT 0;
