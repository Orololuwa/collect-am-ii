-- CreateEnum
CREATE TYPE "PaymentOption" AS ENUM ('bankTransfer', 'paystack', 'stripe');

-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "bankAccountName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankAccountNumber" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "paymentOptions" "PaymentOption"[] DEFAULT ARRAY['bankTransfer', 'paystack', 'stripe']::"PaymentOption"[];

-- AlterTable
ALTER TABLE "Workflow" ADD COLUMN     "bankAccountName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankAccountNumber" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "paymentOptions" "PaymentOption"[] DEFAULT ARRAY['bankTransfer', 'paystack', 'stripe']::"PaymentOption"[];

