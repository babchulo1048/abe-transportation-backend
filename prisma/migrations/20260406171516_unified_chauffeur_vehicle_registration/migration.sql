/*
  Warnings:

  - A unique constraint covering the columns `[vehicleId]` on the table `driver_profiles` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "ChauffeurApplicationStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "driver_profiles" ADD COLUMN     "forHirePermitPath" TEXT,
ADD COLUMN     "insuranceCertPath" TEXT,
ADD COLUMN     "nickname" TEXT,
ADD COLUMN     "portPermitPath" TEXT,
ADD COLUMN     "vehicleId" TEXT;

-- AlterTable
ALTER TABLE "vehicles" ADD COLUMN     "category" "VehicleType";

-- CreateTable
CREATE TABLE "chauffeur_applications" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "status" "ChauffeurApplicationStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "fullName" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "vehicleYear" INTEGER NOT NULL,
    "vehicleMake" TEXT NOT NULL,
    "vehicleModel" TEXT NOT NULL,
    "vehicleColor" TEXT NOT NULL,
    "vehiclePlate" TEXT NOT NULL,
    "vehicleCategory" "VehicleType" NOT NULL,
    "licenseNumber" TEXT NOT NULL,
    "licenseExpiryDate" TIMESTAMP(3) NOT NULL,
    "insuranceExpiryDate" TIMESTAMP(3) NOT NULL,
    "insuranceCertPath" TEXT,
    "portPermitPath" TEXT,
    "forHirePermitPath" TEXT,
    "reviewedBy" TEXT,
    "reviewNotes" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chauffeur_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chauffeur_applications_token_key" ON "chauffeur_applications"("token");

-- CreateIndex
CREATE INDEX "chauffeur_applications_token_idx" ON "chauffeur_applications"("token");

-- CreateIndex
CREATE INDEX "chauffeur_applications_status_idx" ON "chauffeur_applications"("status");

-- CreateIndex
CREATE UNIQUE INDEX "driver_profiles_vehicleId_key" ON "driver_profiles"("vehicleId");

-- AddForeignKey
ALTER TABLE "driver_profiles" ADD CONSTRAINT "driver_profiles_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
