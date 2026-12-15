-- CreateEnum
CREATE TYPE "CardKind" AS ENUM ('CREDIT', 'DEBIT');

-- CreateEnum
CREATE TYPE "CardNetwork" AS ENUM ('VISA', 'MASTERCARD', 'AMEX', 'OTHER');

-- CreateEnum
CREATE TYPE "CardPaymentKind" AS ENUM ('MINIMUM', 'STATEMENT_TOTAL', 'FULL_BALANCE', 'PARTIAL');

-- AlterEnum
ALTER TYPE "AccountType" ADD VALUE 'CREDIT_CARD';

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "cardId" TEXT;

-- CreateTable
CREATE TABLE "Card" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "CardKind" NOT NULL,
    "name" TEXT NOT NULL,
    "network" "CardNetwork" NOT NULL DEFAULT 'OTHER',
    "last4" VARCHAR(4),
    "institutionId" TEXT,
    "accountId" TEXT NOT NULL,
    "creditLimit" DECIMAL(18,2),
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Card_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CardCycle" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "closingDay" INTEGER NOT NULL,
    "dueDay" INTEGER,
    "dueDaysAfterClosing" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CardCycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CardStatement" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "closingDate" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "statementBalance" DECIMAL(18,2) NOT NULL,
    "minimumPayment" DECIMAL(18,2),
    "source" "TransactionSource" NOT NULL DEFAULT 'SYSTEM',
    "lastReminderOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CardStatement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CardPayment" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "statementId" TEXT,
    "kind" "CardPaymentKind" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CardPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Card_userId_kind_idx" ON "Card"("userId", "kind");

-- CreateIndex
CREATE INDEX "Card_accountId_idx" ON "Card"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "CardCycle_cardId_effectiveFrom_key" ON "CardCycle"("cardId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "CardStatement_cardId_dueDate_idx" ON "CardStatement"("cardId", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "CardStatement_cardId_closingDate_key" ON "CardStatement"("cardId", "closingDate");

-- CreateIndex
CREATE UNIQUE INDEX "CardPayment_transactionId_key" ON "CardPayment"("transactionId");

-- CreateIndex
CREATE INDEX "CardPayment_statementId_idx" ON "CardPayment"("statementId");

-- CreateIndex
CREATE INDEX "Transaction_cardId_date_idx" ON "Transaction"("cardId", "date");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Card" ADD CONSTRAINT "Card_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Card" ADD CONSTRAINT "Card_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Card" ADD CONSTRAINT "Card_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardCycle" ADD CONSTRAINT "CardCycle_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardStatement" ADD CONSTRAINT "CardStatement_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardPayment" ADD CONSTRAINT "CardPayment_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardPayment" ADD CONSTRAINT "CardPayment_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "CardStatement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
