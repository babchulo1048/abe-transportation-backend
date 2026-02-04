-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "airlineCode" TEXT,
ADD COLUMN     "airportType" TEXT,
ADD COLUMN     "carryOnOnly" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "fboTerminal" TEXT,
ADD COLUMN     "flightNumber" TEXT,
ADD COLUMN     "hasGlobalEntry" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pilotContact" TEXT,
ADD COLUMN     "tailNumber" TEXT;
