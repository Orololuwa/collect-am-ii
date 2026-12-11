-- AlterTable
ALTER TABLE "templates" ADD COLUMN     "letterhead" JSONB,
ALTER COLUMN "usesLetterhead" SET DEFAULT false;

