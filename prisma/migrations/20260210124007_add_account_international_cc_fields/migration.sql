-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "passengerCountryCode" TEXT NOT NULL DEFAULT '+1',
ADD COLUMN     "passengerWhatsapp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "secondaryEmail" TEXT;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "countryCode" TEXT NOT NULL DEFAULT '+1',
ADD COLUMN     "whatsappEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "user_phone_idx" ON "user"("phone");
