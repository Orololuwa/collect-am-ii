-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "eventAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "DealStep" ADD COLUMN     "collectsCaution" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "dueBeforeEventHours" INTEGER;

-- AlterTable
ALTER TABLE "WorkflowStep" ADD COLUMN     "collectsCaution" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "dueBeforeEventHours" INTEGER;

