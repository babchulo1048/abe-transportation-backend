-- CreateEnum
CREATE TYPE "TripDirection" AS ENUM ('ARRIVAL', 'DEPARTURE');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "tripDirection" "TripDirection";
