import { z } from "zod";

import {
  isLetterheadFont,
  LETTERHEAD_HEADER_STYLES,
  LETTERHEAD_LOGO_SIZES,
  MAX_FOOTER_TEXT,
  MAX_LETTERHEAD_TEXT,
  normalizeHex,
} from "./letterhead";

z.config({ jitless: true });

export const SAVE_LETTERHEAD_INTENT = "saveLetterhead";
export const MAX_LOGO_BYTES = 1_000_000;

const text = (max = MAX_LETTERHEAD_TEXT) =>
  z
    .string()
    .trim()
    .max(max, { message: "documents:letterhead.tooLong" })
    .optional()
    .default("");

const color = z
  .string({ message: "documents:letterhead.colors.invalid" })
  .transform((value, context) => {
    const hex = normalizeHex(value);
    if (!hex) {
      context.addIssue({
        code: "custom",
        message: "documents:letterhead.colors.invalid",
      });
      return z.NEVER;
    }
    return hex;
  });

const font = z
  .string({ message: "documents:letterhead.fonts.invalid" })
  .refine(isLetterheadFont, { message: "documents:letterhead.fonts.invalid" });

export const letterheadFormSchema = z.object({
  /** "" follows the main colour. */
  accentColor: z
    .string()
    .optional()
    .default("")
    .transform((value, context) => {
      if (!value.trim()) return "";
      const hex = normalizeHex(value);
      if (!hex) {
        context.addIssue({
          code: "custom",
          message: "documents:letterhead.colors.invalid",
        });
        return z.NEVER;
      }
      return hex;
    }),
  address: text(),
  bodyFont: font,
  displayName: text(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .optional()
    .default("")
    .refine((value) => !value || z.email().safeParse(value).success, {
      message: "documents:letterhead.emailInvalid",
    }),
  footerContact: z.boolean().optional().default(false),
  footerText: text(MAX_FOOTER_TEXT),
  headerStyle: z.enum(LETTERHEAD_HEADER_STYLES),
  headingFont: font,
  instagram: text(),
  intent: z.literal(SAVE_LETTERHEAD_INTENT),
  logo: z
    .file()
    .max(MAX_LOGO_BYTES, {
      message: "organizations:settings.general.errors.logoTooLarge",
    })
    .mime(["image/png", "image/jpeg", "image/jpg", "image/gif", "image/webp"], {
      message: "organizations:settings.general.errors.invalidFileType",
    })
    .optional(),
  /** "keep" leaves the logo alone; "organization" goes back to the org's. */
  logoSource: z.enum(["keep", "organization"]).optional().default("keep"),
  logoSize: z.enum(LETTERHEAD_LOGO_SIZES),
  mainColor: color,
  pageNumbers: z.boolean().optional().default(false),
  phone: text(),
  registrationNumber: text(),
  tagline: text(),
  textColor: color,
  website: text(),
});

export type LetterheadFormValues = z.output<typeof letterheadFormSchema>;
