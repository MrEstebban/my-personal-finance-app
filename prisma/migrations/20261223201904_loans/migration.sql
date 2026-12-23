-- CreateEnum
CREATE TYPE "LoanInterestBase" AS ENUM ('OUTSTANDING', 'ORIGINAL');

-- CreateEnum
CREATE TYPE "LoanRepayment" AS ENUM ('FLEXIBLE', 'INSTALLMENTS');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AccountType" ADD VALUE 'LOAN_RECEIVABLE';
ALTER TYPE "AccountType" ADD VALUE 'LOAN_PAYABLE';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "loanReminderDays" INTEGER DEFAULT 3;

-- CreateTable
CREATE TABLE "LoanDetails" (
    "accountId" TEXT NOT NULL,
    "counterparty" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "monthlyRate" DECIMAL(9,4) NOT NULL DEFAULT 0,
    "interestBase" "LoanInterestBase" NOT NULL DEFAULT 'OUTSTANDING',
    "interestDay" INTEGER NOT NULL,
    "repayment" "LoanRepayment" NOT NULL DEFAULT 'FLEXIBLE',
    "installments" INTEGER,
    "firstDueDate" DATE,
    "expectedPayoffDate" DATE,
    "writtenOffAt" DATE,
    "writeOffTransactionId" TEXT,
    "lastReminderOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoanDetails_pkey" PRIMARY KEY ("accountId")
);

-- CreateTable
CREATE TABLE "LoanInterestCharge" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "periodEnd" DATE NOT NULL,
    "transactionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoanInterestCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LoanDetails_writeOffTransactionId_key" ON "LoanDetails"("writeOffTransactionId");

-- CreateIndex
CREATE UNIQUE INDEX "LoanInterestCharge_transactionId_key" ON "LoanInterestCharge"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "LoanInterestCharge_accountId_periodEnd_key" ON "LoanInterestCharge"("accountId", "periodEnd");

-- AddForeignKey
ALTER TABLE "LoanDetails" ADD CONSTRAINT "LoanDetails_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanDetails" ADD CONSTRAINT "LoanDetails_writeOffTransactionId_fkey" FOREIGN KEY ("writeOffTransactionId") REFERENCES "Transaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanInterestCharge" ADD CONSTRAINT "LoanInterestCharge_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LoanDetails"("accountId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanInterestCharge" ADD CONSTRAINT "LoanInterestCharge_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
