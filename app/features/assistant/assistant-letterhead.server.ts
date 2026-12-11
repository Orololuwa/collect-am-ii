import { z } from "zod";

import { addConversationNote } from "./assistant-conversations.server";
import { updateNote } from "./assistant-prompt.server";
import type { AssistantToolContext } from "./assistant-tool";
import { AssistantToolError } from "./assistant-tool";
import type {
  LetterheadChange,
  LetterheadChangeField,
  SetupCard,
} from "./assistant-types";
import { createPendingAction } from "./pending-actions.server";
import type {
  LetterheadOrganization,
  LetterheadSettings,
  LetterheadSnapshot,
} from "~/features/documents/letterhead";
import {
  contrastRatio,
  DEFAULT_LETTERHEAD,
  LETTERHEAD_FONTS,
  LETTERHEAD_HEADER_STYLES,
  LETTERHEAD_LOGO_SIZES,
  MAX_FOOTER_TEXT,
  MAX_LETTERHEAD_TEXT,
  normalizeHex,
  READABLE_CONTRAST,
  resolveLetterhead,
  WHITE,
} from "~/features/documents/letterhead";
import {
  retrieveLetterhead,
  saveLetterhead,
} from "~/features/documents/letterhead.server";
import { logoColors } from "~/features/documents/logo-colors.server";
import type { AssistantPendingAction, Prisma } from "~/generated/client";
import { prisma } from "~/utils/database.server";

/**
 * The letterhead from the chat: what it is now, the logo's colours, and
 * changes the member confirms on a card ("make my documents pink", "use my
 * logo's colours", "put my phone number on my invoices").
 */

const FONT_FAMILIES = LETTERHEAD_FONTS.map((font) => font.family) as [
  string,
  ...string[],
];

const hex = z
  .string()
  .trim()
  .refine((value) => normalizeHex(value) !== null, {
    message: 'A hex colour, like "#c2185b".',
  })
  .transform((value) => normalizeHex(value) ?? value);

/** Models sometimes write an empty string as two quote marks. */
const blank = (value: string) => (/^(""|'')$/.test(value) ? "" : value);

const text = (max = MAX_LETTERHEAD_TEXT) =>
  z.string().trim().max(max).transform(blank);

/** A hex colour, or an empty string to follow the main colour. */
const accent = z
  .string()
  .trim()
  .transform(blank)
  .refine((value) => value === "" || normalizeHex(value) !== null, {
    message: 'A hex colour, like "#c2185b", or an empty string.',
  })
  .transform((value) => (value ? (normalizeHex(value) ?? value) : ""));

export const letterheadChangeInputSchema = z
  .object({
    accentColor: accent
      .optional()
      .describe(
        "Leave it out to keep the accent. An empty string makes it follow the main colour.",
      ),
    address: text().optional(),
    bodyFont: z.enum(FONT_FAMILIES).optional(),
    displayName: text()
      .optional()
      .describe(
        "The name printed on documents; an empty string uses the business name.",
      ),
    email: z
      .string()
      .trim()
      .transform(blank)
      .refine((value) => value === "" || z.email().safeParse(value).success, {
        message: "An email address, or an empty string.",
      })
      .optional()
      .describe("An empty string uses the billing email."),
    footerContact: z
      .boolean()
      .optional()
      .describe("Show the contact details in the footer."),
    footerText: text(MAX_FOOTER_TEXT).optional(),
    headerStyle: z.enum(LETTERHEAD_HEADER_STYLES).optional(),
    headingFont: z.enum(FONT_FAMILIES).optional(),
    instagram: text().optional(),
    logoSize: z.enum(LETTERHEAD_LOGO_SIZES).optional(),
    mainColor: hex.optional(),
    pageNumbers: z.boolean().optional(),
    phone: text().optional(),
    registrationNumber: text().optional().describe("RC number or TIN."),
    tagline: text().optional(),
    textColor: hex.optional(),
    website: text().optional(),
  })
  .refine(
    (input) => Object.values(input).some((value) => value !== undefined),
    {
      message: "Give at least one setting to change.",
    },
  );

export type LetterheadChangeInput = z.output<
  typeof letterheadChangeInputSchema
>;

/** The settings the assistant can change, in the order the card lists them. */
const CHANGE_FIELDS: LetterheadChangeField[] = [
  "mainColor",
  "accentColor",
  "textColor",
  "headingFont",
  "bodyFont",
  "headerStyle",
  "logoSize",
  "displayName",
  "tagline",
  "address",
  "phone",
  "email",
  "website",
  "instagram",
  "registrationNumber",
  "footerText",
  "footerContact",
  "pageNumbers",
];

type LetterheadChangePayload = { changes: LetterheadChange[] };

export type UpdateLetterheadResult = {
  kind: "updateLetterhead";
  changed: LetterheadChangeField[];
};

async function organizationFor(
  organizationId: string,
): Promise<LetterheadOrganization> {
  const organization = await prisma.organization.findUniqueOrThrow({
    select: { billingEmail: true, imageUrl: true, name: true },
    where: { id: organizationId },
  });
  return {
    billingEmail: organization.billingEmail,
    imageUrl: organization.imageUrl ?? "",
    name: organization.name,
  };
}

function withChanges(
  settings: LetterheadSettings,
  changes: readonly LetterheadChange[],
): LetterheadSettings {
  const next: Record<string, unknown> = { ...settings };
  for (const change of changes) next[change.field] = change.to;
  return next as LetterheadSettings;
}

/** The letterhead as it is, with every setting the assistant can change. */
export async function getLetterheadForAssistant({
  organizationId,
}: AssistantToolContext) {
  const [saved, organization] = await Promise.all([
    retrieveLetterhead(organizationId),
    organizationFor(organizationId),
  ]);
  const settings = saved ?? DEFAULT_LETTERHEAD;
  const resolved = resolveLetterhead(settings, organization);
  return {
    // Documents only carry it once it's been saved.
    saved: saved !== null,
    settings: Object.fromEntries(
      CHANGE_FIELDS.map((field) => [field, settings[field]]),
    ),
    printedName: resolved.name,
    accentFollowsMain: settings.accentColor === "",
    logo: settings.logoUrl
      ? "its own logo"
      : organization.imageUrl
        ? "the business's logo"
        : "none",
    options: {
      fonts: FONT_FAMILIES,
      headerStyles: {
        band: "a full-width strip in the main colour, logo and name on it; contact details move to the footer",
        centred: "logo above the name, details in one line under it",
        classic:
          "logo on the left, contact details on the right, a line in the main colour under it",
      },
      logoSizes: LETTERHEAD_LOGO_SIZES,
    },
  };
}

/** The logo's strongest colours, and a main and accent colour from them. */
export async function readLetterheadLogoColors({
  organizationId,
}: AssistantToolContext) {
  const [saved, organization] = await Promise.all([
    retrieveLetterhead(organizationId),
    organizationFor(organizationId),
  ]);
  const logo = saved?.logoUrl || organization.imageUrl;
  if (!logo) {
    throw new AssistantToolError(
      "noLogo",
      "The business has no logo yet. The member can upload one on the Letterhead page (Documents → Letterhead).",
    );
  }
  const colors = await logoColors(logo);
  if (colors.length === 0) {
    throw new AssistantToolError(
      "noLogoColors",
      "Couldn't read colours from the logo: it may be black and white, or not an image the server can open. Ask the member which colours they want.",
    );
  }
  const [main, second] = colors as [string, ...string[]];
  return {
    colors,
    suggestion: {
      accentColor: second ?? "",
      mainColor: main,
    },
  };
}

/** Things worth telling the member about the colours they'll get. */
function colourWarnings(settings: LetterheadSettings) {
  const warnings: string[] = [];
  if (contrastRatio(settings.mainColor, WHITE) < 3) {
    warnings.push(
      "The main colour is light: headings in it are hard to read on white, and text on the band switches to near-black.",
    );
  }
  if (contrastRatio(settings.textColor, WHITE) < READABLE_CONTRAST) {
    warnings.push("The text colour is too light to read comfortably on white.");
  }
  return warnings;
}

/**
 * Prepares a letterhead change: only the settings that differ from today's
 * go on the card. Nothing changes until the member confirms it.
 */
export async function draftLetterheadChange(
  input: LetterheadChangeInput,
  { organizationId, userId, conversationId }: AssistantToolContext,
) {
  const current =
    (await retrieveLetterhead(organizationId)) ?? DEFAULT_LETTERHEAD;
  const changes: LetterheadChange[] = CHANGE_FIELDS.flatMap((field) => {
    const to = input[field];
    if (to === undefined || to === current[field]) return [];
    return [{ field, from: current[field], to }];
  });
  if (changes.length === 0) {
    throw new AssistantToolError(
      "noChange",
      "The letterhead already has those settings.",
    );
  }
  const payload: LetterheadChangePayload = { changes };
  const action = await createPendingAction({
    conversationId,
    kind: "updateLetterhead",
    organizationId,
    payload: payload as unknown as Prisma.InputJsonValue,
    userId,
  });
  return {
    actionId: action.id,
    changes,
    note: "Nothing has changed yet. The member confirms it with the button on the card. Sent documents keep the letterhead they were sent with.",
    status: "awaitingConfirmation" as const,
    warnings: colourWarnings(withChanges(current, changes)),
  };
}

/** Saves the change on top of the letterhead as it is when confirmed. */
export async function executeLetterheadChange(
  action: AssistantPendingAction,
  { organizationId, userId }: AssistantToolContext,
) {
  const { changes } = action.payload as unknown as LetterheadChangePayload;
  const current =
    (await retrieveLetterhead(organizationId)) ?? DEFAULT_LETTERHEAD;
  const { logoUrl: _logoUrl, ...settings } = withChanges(current, changes);
  await saveLetterhead({
    organizationId,
    settings,
    useOrganizationLogo: false,
    userId,
  });
  const result: UpdateLetterheadResult = {
    changed: changes.map((change) => change.field),
    kind: "updateLetterhead",
  };
  return {
    afterConfirm: async () => {
      await addConversationNote(
        action.conversationId,
        updateNote(
          `The member confirmed request ${action.id}: the letterhead was saved (${result.changed.join(", ")}). New and draft documents use it; sent ones keep theirs.`,
        ),
      );
    },
    result,
  };
}

/** The letterhead part of a setup card: the changes and how the top of a document looks with them. */
export async function letterheadCardFor(
  action: AssistantPendingAction,
  organizationId: string,
): Promise<NonNullable<SetupCard["letterhead"]>> {
  const { changes } = action.payload as unknown as LetterheadChangePayload;
  const [current, organization] = await Promise.all([
    retrieveLetterhead(organizationId),
    organizationFor(organizationId),
  ]);
  const settings = withChanges(current ?? DEFAULT_LETTERHEAD, changes);
  const letterhead = resolveLetterhead(settings, organization);
  const preview: LetterheadSnapshot = {
    headerStyle: letterhead.headerStyle,
    letterhead,
  };
  return { changes, preview };
}
