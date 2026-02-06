/*
  Warnings:

  - A unique constraint covering the columns `[paypalOrderId]` on the table `payment` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[paypalCaptureId]` on the table `payment` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "payment" ADD COLUMN     "accountNotes" TEXT,
ADD COLUMN     "accountNumber" TEXT,
ADD COLUMN     "paymentMethod" TEXT NOT NULL DEFAULT 'SQUARE',
ADD COLUMN     "paypalCaptureId" TEXT,
ADD COLUMN     "paypalOrderId" TEXT,
ADD COLUMN     "paypalPayerId" TEXT,
ADD COLUMN     "paypalVaultToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "payment_paypalOrderId_key" ON "payment"("paypalOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_paypalCaptureId_key" ON "payment"("paypalCaptureId");
