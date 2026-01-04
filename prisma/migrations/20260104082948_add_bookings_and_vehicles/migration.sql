/*
  Warnings:

  - A unique constraint covering the columns `[confirmationId]` on the table `bookings` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `confirmationId` to the `bookings` table without a default value. This is not possible if the table is not empty.
  - Added the required column `passengerName` to the `bookings` table without a default value. This is not possible if the table is not empty.
  - Added the required column `passengerPhone` to the `bookings` table without a default value. This is not possible if the table is not empty.
  - Added the required column `pickupAddress` to the `bookings` table without a default value. This is not possible if the table is not empty.
  - Added the required column `pickupDateTime` to the `bookings` table without a default value. This is not possible if the table is not empty.
  - Added the required column `type` to the `bookings` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "BookingType" AS ENUM ('AIRPORT_TRANSFER', 'HOURLY_CHARTER');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'ASSIGNED', 'EN_ROUTE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VehicleStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'MAINTENANCE');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "confirmationId" TEXT NOT NULL,
ADD COLUMN     "dropoffAddress" TEXT,
ADD COLUMN     "hours" INTEGER,
ADD COLUMN     "passengerEmail" TEXT,
ADD COLUMN     "passengerName" TEXT NOT NULL,
ADD COLUMN     "passengerPhone" TEXT NOT NULL,
ADD COLUMN     "pickupAddress" TEXT NOT NULL,
ADD COLUMN     "pickupDateTime" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "specialInstructions" TEXT,
ADD COLUMN     "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "type" "BookingType" NOT NULL,
ADD COLUMN     "vehicleId" TEXT;

-- CreateTable
CREATE TABLE "vehicles" (
    "id" TEXT NOT NULL,
    "make" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "color" TEXT NOT NULL,
    "licensePlate" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 4,
    "status" "VehicleStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_licensePlate_key" ON "vehicles"("licensePlate");

-- CreateIndex
CREATE INDEX "vehicles_status_idx" ON "vehicles"("status");

-- CreateIndex
CREATE INDEX "vehicles_licensePlate_idx" ON "vehicles"("licensePlate");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_confirmationId_key" ON "bookings"("confirmationId");

-- CreateIndex
CREATE INDEX "bookings_userId_idx" ON "bookings"("userId");

-- CreateIndex
CREATE INDEX "bookings_driverId_idx" ON "bookings"("driverId");

-- CreateIndex
CREATE INDEX "bookings_status_idx" ON "bookings"("status");

-- CreateIndex
CREATE INDEX "bookings_pickupDateTime_idx" ON "bookings"("pickupDateTime");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
