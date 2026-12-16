-- CreateEnum
CREATE TYPE "InstallmentMethod" AS ENUM ('FIXED_PRINCIPAL', 'FIXED_PAYMENT');

-- CreateTable
CREATE TABLE "CardInstallmentPlan" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "installments" INTEGER NOT NULL,
    "rateEa" DECIMAL(9,4) NOT NULL,
    "method" "InstallmentMethod" NOT NULL DEFAULT 'FIXED_PRINCIPAL',
    "settledOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CardInstallmentPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CardInstallmentCharge" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "closingDate" DATE NOT NULL,
    "transactionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CardInstallmentCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CardInstallmentPlan_transactionId_key" ON "CardInstallmentPlan"("transactionId");

-- CreateIndex
CREATE INDEX "CardInstallmentPlan_cardId_idx" ON "CardInstallmentPlan"("cardId");

-- CreateIndex
CREATE UNIQUE INDEX "CardInstallmentCharge_transactionId_key" ON "CardInstallmentCharge"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "CardInstallmentCharge_planId_number_key" ON "CardInstallmentCharge"("planId", "number");

-- AddForeignKey
ALTER TABLE "CardInstallmentPlan" ADD CONSTRAINT "CardInstallmentPlan_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardInstallmentPlan" ADD CONSTRAINT "CardInstallmentPlan_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardInstallmentCharge" ADD CONSTRAINT "CardInstallmentCharge_planId_fkey" FOREIGN KEY ("planId") REFERENCES "CardInstallmentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardInstallmentCharge" ADD CONSTRAINT "CardInstallmentCharge_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
