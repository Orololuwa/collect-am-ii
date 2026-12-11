import type { LetterheadOrganization } from "./letterhead";
import {
  contrastRatio,
  READABLE_CONTRAST,
  resolveLetterhead,
  WHITE,
} from "./letterhead";
import { retrieveLetterhead } from "./letterhead.server";
import type { EmailSender } from "~/components/email/email-layout";

/**
 * Who a customer email is from: the letterhead's name and logo, with its
 * main colour on the buttons when white text reads on it. Without a saved
 * letterhead, the organization's own name and logo.
 */
export async function emailSenderFor({
  organizationId,
  organization,
}: {
  organizationId: string;
  organization: LetterheadOrganization;
}): Promise<EmailSender> {
  const settings = await retrieveLetterhead(organizationId);
  if (!settings) {
    return { logoUrl: organization.imageUrl, name: organization.name };
  }
  const letterhead = resolveLetterhead(settings, organization);
  return {
    accentColor:
      contrastRatio(letterhead.mainColor, WHITE) >= READABLE_CONTRAST
        ? letterhead.mainColor
        : null,
    logoUrl: letterhead.logo,
    name: letterhead.name,
  };
}
