-- Varejo e financeiro: quantidade fracionada, código de barras, estoque mínimo, limite de desconto,
-- idempotência das vendas, contas a pagar/receber (com fiado) e custo do item para o relatório de lucro

-- CreateEnum
CREATE TYPE "FinancialEntryType" AS ENUM ('PAYABLE', 'RECEIVABLE');

-- CreateEnum
CREATE TYPE "FinancialEntryStatus" AS ENUM ('OPEN', 'PAID', 'CANCELLED');

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'STORE_CREDIT';

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "creditLimit" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "maxDiscountPercent" DECIMAL(5,2) NOT NULL DEFAULT 50,
ALTER COLUMN "image" SET DEFAULT '/uploads/profile.png';

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "barcode" TEXT,
ADD COLUMN     "minStock" DECIMAL(12,3) NOT NULL DEFAULT 0,
ALTER COLUMN "quantityInStock" SET DEFAULT 0,
ALTER COLUMN "quantityInStock" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN     "invoiceKey" TEXT;

-- AlterTable
ALTER TABLE "PurchaseItem" ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "creditDueDate" DATE,
ADD COLUMN     "idempotencyHash" TEXT,
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "offline" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "unit" TEXT NOT NULL DEFAULT 'UN',
ADD COLUMN     "unitCost" DECIMAL(12,2),
ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "returnedQuantity" SET DEFAULT 0,
ALTER COLUMN "returnedQuantity" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "SaleReturnItem" ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "StockMovement" ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "balanceAfter" SET DATA TYPE DECIMAL(12,3);

-- CreateTable
CREATE TABLE "FinancialEntry" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "type" "FinancialEntryType" NOT NULL,
    "status" "FinancialEntryStatus" NOT NULL DEFAULT 'OPEN',
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT '',
    "amount" DECIMAL(12,2) NOT NULL,
    "paidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "dueDate" DATE NOT NULL,
    "installment" INTEGER NOT NULL DEFAULT 1,
    "installments" INTEGER NOT NULL DEFAULT 1,
    "clientId" TEXT,
    "supplierId" TEXT,
    "partyName" TEXT,
    "saleId" TEXT,
    "purchaseId" TEXT,
    "userId" TEXT,
    "userName" TEXT NOT NULL,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialPayment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "cashMovementId" TEXT,
    "userId" TEXT,
    "userName" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FinancialEntry_companyId_type_status_dueDate_idx" ON "FinancialEntry"("companyId", "type", "status", "dueDate");

-- CreateIndex
CREATE INDEX "FinancialEntry_clientId_status_idx" ON "FinancialEntry"("clientId", "status");

-- CreateIndex
CREATE INDEX "FinancialEntry_saleId_idx" ON "FinancialEntry"("saleId");

-- CreateIndex
CREATE INDEX "FinancialEntry_purchaseId_idx" ON "FinancialEntry"("purchaseId");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialPayment_cashMovementId_key" ON "FinancialPayment"("cashMovementId");

-- CreateIndex
CREATE INDEX "FinancialPayment_entryId_idx" ON "FinancialPayment"("entryId");

-- CreateIndex
CREATE INDEX "FinancialPayment_companyId_paidAt_idx" ON "FinancialPayment"("companyId", "paidAt");

-- CreateIndex
CREATE UNIQUE INDEX "Product_companyId_barcode_key" ON "Product"("companyId", "barcode");

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_companyId_invoiceKey_key" ON "Purchase"("companyId", "invoiceKey");

-- CreateIndex
CREATE UNIQUE INDEX "Sale_companyId_idempotencyKey_key" ON "Sale"("companyId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialPayment" ADD CONSTRAINT "FinancialPayment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialPayment" ADD CONSTRAINT "FinancialPayment_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "FinancialEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialPayment" ADD CONSTRAINT "FinancialPayment_cashMovementId_fkey" FOREIGN KEY ("cashMovementId") REFERENCES "CashMovement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialPayment" ADD CONSTRAINT "FinancialPayment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- O custo passou a ser gravado em cada item vendido. Nas vendas antigas não há registro do custo da época:
-- usa o custo atual do produto como estimativa (itens de produtos já excluídos ficam sem custo)
UPDATE "SaleItem" AS item SET "unitCost" = product."unitCost", "unit" = product."unit"
FROM "Product" AS product WHERE product."id" = item."productId";

-- O avatar padrão apontava para um arquivo que não existe (.jpg)
UPDATE "Company" SET "image" = '/uploads/profile.png' WHERE "image" = '/uploads/profile.jpg';
UPDATE "User" SET "image" = '/uploads/profile.png' WHERE "image" = '/uploads/profile.jpg';
