-- AlterTable
ALTER TABLE "DealDocumentVersion" ADD COLUMN     "letterhead" JSONB;

-- AlterTable
ALTER TABLE "templates" ADD COLUMN     "headerStyle" "LetterheadHeaderStyle",
ADD COLUMN     "usesLetterhead" BOOLEAN NOT NULL DEFAULT true;

