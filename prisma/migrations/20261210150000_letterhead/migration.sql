-- CreateEnum
CREATE TYPE "LetterheadHeaderStyle" AS ENUM ('classic', 'band', 'centred');

-- CreateEnum
CREATE TYPE "LetterheadLogoSize" AS ENUM ('small', 'medium', 'large');

-- CreateTable
CREATE TABLE "Letterhead" (
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,
    "logoUrl" TEXT NOT NULL DEFAULT '',
    "logoSize" "LetterheadLogoSize" NOT NULL DEFAULT 'medium',
    "displayName" TEXT NOT NULL DEFAULT '',
    "tagline" TEXT NOT NULL DEFAULT '',
    "mainColor" TEXT NOT NULL DEFAULT '#1f2937',
    "accentColor" TEXT NOT NULL DEFAULT '#6b7280',
    "textColor" TEXT NOT NULL DEFAULT '#111827',
    "headingFont" TEXT NOT NULL DEFAULT 'Inter',
    "bodyFont" TEXT NOT NULL DEFAULT 'Inter',
    "headerStyle" "LetterheadHeaderStyle" NOT NULL DEFAULT 'classic',
    "address" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "website" TEXT NOT NULL DEFAULT '',
    "instagram" TEXT NOT NULL DEFAULT '',
    "registrationNumber" TEXT NOT NULL DEFAULT '',
    "footerText" TEXT NOT NULL DEFAULT '',
    "footerContact" BOOLEAN NOT NULL DEFAULT true,
    "pageNumbers" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Letterhead_pkey" PRIMARY KEY ("organizationId")
);

-- AddForeignKey
ALTER TABLE "Letterhead" ADD CONSTRAINT "Letterhead_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

