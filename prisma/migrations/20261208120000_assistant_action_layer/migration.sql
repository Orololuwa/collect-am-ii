-- Assistant action layer: where deal events came from, and drafts the
-- assistant prepares that run only once the member confirms them.


-- CreateEnum
CREATE TYPE "DealEventVia" AS ENUM ('web', 'assistant', 'api');

-- CreateEnum
CREATE TYPE "AssistantActionKind" AS ENUM ('sendDocument');

-- CreateEnum
CREATE TYPE "AssistantActionStatus" AS ENUM ('pending', 'running', 'confirmed', 'cancelled');

-- AlterTable
ALTER TABLE "DealEvent" ADD COLUMN     "via" "DealEventVia" NOT NULL DEFAULT 'web';

-- CreateTable
CREATE TABLE "AssistantPendingAction" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "AssistantActionKind" NOT NULL,
    "payload" JSONB NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "status" "AssistantActionStatus" NOT NULL DEFAULT 'pending',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "result" JSONB,

    CONSTRAINT "AssistantPendingAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AssistantPendingAction_organizationId_userId_status_idx" ON "AssistantPendingAction"("organizationId", "userId", "status");

-- AddForeignKey
ALTER TABLE "AssistantPendingAction" ADD CONSTRAINT "AssistantPendingAction_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssistantPendingAction" ADD CONSTRAINT "AssistantPendingAction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

