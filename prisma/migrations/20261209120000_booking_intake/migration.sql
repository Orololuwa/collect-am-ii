-- CreateEnum
CREATE TYPE "BookingSourceKind" AS ENUM ('googleForm');

-- CreateEnum
CREATE TYPE "BookingRequestStatus" AS ENUM ('new', 'drafted', 'declined', 'spam');

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "phoneNormalized" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- AlterTable
ALTER TABLE "organization_api_keys" ADD COLUMN     "keyHash" TEXT;

-- CreateTable
CREATE TABLE "BookingSource" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "BookingSourceKind" NOT NULL DEFAULT 'googleForm',
    "workflowId" TEXT,
    "fieldMap" JSONB NOT NULL DEFAULT '{}',
    "questions" JSONB NOT NULL DEFAULT '[]',
    "notifyEmails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pausedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "lastReceivedAt" TIMESTAMP(3),
    "createdById" TEXT,

    CONSTRAINT "BookingSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingSourceRecipient" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "BookingSourceRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingRequest" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL,
    "answers" JSONB NOT NULL,
    "respondentEmail" TEXT,
    "customerName" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT,
    "eventDate" TEXT NOT NULL DEFAULT '',
    "eventTime" TEXT NOT NULL DEFAULT '',
    "venue" TEXT NOT NULL DEFAULT '',
    "packageAnswer" TEXT NOT NULL DEFAULT '',
    "status" "BookingRequestStatus" NOT NULL DEFAULT 'new',
    "customerId" TEXT,

    CONSTRAINT "BookingRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BookingSource_organizationId_archivedAt_idx" ON "BookingSource"("organizationId", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "BookingSourceRecipient_sourceId_userId_key" ON "BookingSourceRecipient"("sourceId", "userId");

-- CreateIndex
CREATE INDEX "BookingRequest_organizationId_status_submittedAt_idx" ON "BookingRequest"("organizationId", "status", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "BookingRequest_sourceId_externalId_key" ON "BookingRequest"("sourceId", "externalId");

-- CreateIndex
CREATE INDEX "Customer_organizationId_phoneNormalized_idx" ON "Customer"("organizationId", "phoneNormalized");

-- CreateIndex
CREATE UNIQUE INDEX "organization_api_keys_keyHash_key" ON "organization_api_keys"("keyHash");

-- AddForeignKey
ALTER TABLE "BookingSource" ADD CONSTRAINT "BookingSource_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingSource" ADD CONSTRAINT "BookingSource_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingSource" ADD CONSTRAINT "BookingSource_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingSourceRecipient" ADD CONSTRAINT "BookingSourceRecipient_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "BookingSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingSourceRecipient" ADD CONSTRAINT "BookingSourceRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingRequest" ADD CONSTRAINT "BookingRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingRequest" ADD CONSTRAINT "BookingRequest_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "BookingSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingRequest" ADD CONSTRAINT "BookingRequest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill: the same rules as normalizePhone() in app/features/customers/phone.ts,
-- with Nigeria (234) as the default country.
UPDATE "Customer" AS c
SET "phoneNormalized" = n.normalized
FROM (
  SELECT id,
    CASE
      WHEN length(international) BETWEEN 8 AND 15 THEN '+' || international
      ELSE NULL
    END AS normalized
  FROM (
    SELECT id,
      CASE
        WHEN length(digits) < 7 THEN ''
        WHEN btrim(phone) LIKE '+%' THEN digits
        WHEN digits LIKE '00%' THEN substr(digits, 3)
        WHEN digits LIKE '0%' THEN '234' || substr(digits, 2)
        WHEN digits LIKE '234%' AND length(digits) > 10 THEN digits
        WHEN length(digits) = 10 THEN '234' || digits
        ELSE digits
      END AS international
    FROM (
      SELECT id, phone, regexp_replace(phone, '\D', '', 'g') AS digits
      FROM "Customer"
    ) AS raw
  ) AS cleaned
) AS n
WHERE c.id = n.id;
