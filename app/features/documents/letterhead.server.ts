import type { LetterheadOrganization, LetterheadSettings } from "./letterhead";
import {
  contrastRatio,
  READABLE_CONTRAST,
  resolveLetterhead,
} from "./letterhead";
import { LOGO_FOLDER } from "~/features/organizations/organization-constants";
import { prisma } from "~/utils/database.server";
import { removeImageFromStorage, uploadImage } from "~/utils/storage.server";

const SETTINGS_FIELDS = {
  accentColor: true,
  address: true,
  bodyFont: true,
  displayName: true,
  email: true,
  footerContact: true,
  footerText: true,
  headerStyle: true,
  headingFont: true,
  instagram: true,
  logoSize: true,
  logoUrl: true,
  mainColor: true,
  pageNumbers: true,
  phone: true,
  registrationNumber: true,
  tagline: true,
  textColor: true,
  website: true,
} as const;

/** The organization's letterhead, or null until it saves one. */
export async function retrieveLetterhead(
  organizationId: string,
): Promise<LetterheadSettings | null> {
  return await prisma.letterhead.findUnique({
    select: SETTINGS_FIELDS,
    where: { organizationId },
  });
}

export async function hasLetterhead(organizationId: string) {
  const found = await prisma.letterhead.findUnique({
    select: { organizationId: true },
    where: { organizationId },
  });
  return found !== null;
}

/**
 * Saves the letterhead. A new logo replaces the letterhead's own one;
 * `useOrganizationLogo` drops it so documents show the organization's logo.
 */
export async function saveLetterhead({
  organizationId,
  userId,
  settings,
  logo,
  useOrganizationLogo,
}: {
  organizationId: string;
  userId: string;
  settings: Omit<LetterheadSettings, "logoUrl">;
  logo?: File;
  useOrganizationLogo: boolean;
}) {
  const current = await prisma.letterhead.findUnique({
    select: { logoUrl: true },
    where: { organizationId },
  });
  let logoUrl = current?.logoUrl ?? "";
  if (logo && logo.size > 0) {
    if (logoUrl) await removeImageFromStorage(logoUrl);
    logoUrl = await uploadImage({
      file: logo,
      folder: LOGO_FOLDER,
      publicId: `${organizationId}-letterhead`,
    });
  } else if (useOrganizationLogo && logoUrl) {
    await removeImageFromStorage(logoUrl);
    logoUrl = "";
  }
  const data = { ...settings, logoUrl, updatedById: userId };
  return await prisma.letterhead.upsert({
    create: { ...data, organizationId },
    select: SETTINGS_FIELDS,
    update: data,
    where: { organizationId },
  });
}

/**
 * The deal room's look from the letterhead: its name and logo, and its main
 * colour for buttons and highlights when text reads on it. Null without a
 * saved letterhead.
 */
export async function dealRoomBrandFor(
  organizationId: string,
  organization: LetterheadOrganization,
) {
  const settings = await retrieveLetterhead(organizationId);
  if (!settings) return null;
  const letterhead = resolveLetterhead(settings, organization);
  const readable =
    contrastRatio(letterhead.mainColor, letterhead.onMain) >= READABLE_CONTRAST;
  return {
    logo: letterhead.logo,
    name: letterhead.name,
    onPrimary: readable ? letterhead.onMain : null,
    primary: readable ? letterhead.mainColor : null,
  };
}
