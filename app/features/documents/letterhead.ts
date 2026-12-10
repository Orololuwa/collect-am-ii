/**
 * The letterhead: a business's look on every document it sends. Shared by
 * the server (saving, drawing documents) and the browser (the live preview),
 * so nothing here touches the database.
 */

export const LETTERHEAD_HEADER_STYLES = ["classic", "band", "centred"] as const;
export type LetterheadHeaderStyle = (typeof LETTERHEAD_HEADER_STYLES)[number];

export const LETTERHEAD_LOGO_SIZES = ["small", "medium", "large"] as const;
export type LetterheadLogoSize = (typeof LETTERHEAD_LOGO_SIZES)[number];

/** Logo heights in pixels on an A4 page drawn at 96 dpi. */
export const LOGO_HEIGHTS: Record<LetterheadLogoSize, number> = {
  large: 72,
  medium: 52,
  small: 36,
};

/**
 * Fonts the PDF renderer is known to draw, all from Google Fonts. Anything
 * else falls back to Inter.
 */
export const LETTERHEAD_FONTS = [
  { family: "Inter", kind: "sans" },
  { family: "Poppins", kind: "sans" },
  { family: "Montserrat", kind: "sans" },
  { family: "DM Sans", kind: "sans" },
  { family: "Nunito", kind: "sans" },
  { family: "Lora", kind: "serif" },
  { family: "Playfair Display", kind: "serif" },
  { family: "Source Serif 4", kind: "serif" },
] as const;
export type LetterheadFont = (typeof LETTERHEAD_FONTS)[number]["family"];

export const DEFAULT_FONT: LetterheadFont = "Inter";

export function isLetterheadFont(value: string): value is LetterheadFont {
  return LETTERHEAD_FONTS.some((font) => font.family === value);
}

/** A CSS font-family stack with a fallback of the same kind. */
export function fontStack(family: string) {
  const font =
    LETTERHEAD_FONTS.find((entry) => entry.family === family) ??
    LETTERHEAD_FONTS[0];
  return font.kind === "serif"
    ? `"${font.family}", Georgia, "Times New Roman", serif`
    : `"${font.family}", system-ui, -apple-system, "Segoe UI", sans-serif`;
}

/** The Google Fonts stylesheet for the fonts a letterhead uses. */
export function googleFontsUrl(families: string[]) {
  const unique = [...new Set(families.filter(isLetterheadFont))];
  const query = unique
    .map(
      (family) => `family=${encodeURIComponent(family)}:wght@400;500;600;700`,
    )
    .join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

export const MAX_LETTERHEAD_TEXT = 200;
export const MAX_FOOTER_TEXT = 300;

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: string) {
  return HEX.test(value);
}

/** "#ABC" or "abc123" → "#aabbcc" / "#abc123"; null when it isn't a colour. */
export function normalizeHex(value: string): string | null {
  const raw = value.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(raw)) {
    return `#${raw
      .split("")
      .map((digit) => digit + digit)
      .join("")}`;
  }
  return /^[0-9a-f]{6}$/.test(raw) ? `#${raw}` : null;
}

function channels(hex: string): [number, number, number] {
  const full = normalizeHex(hex) ?? "#000000";
  return [1, 3, 5].map((at) => Number.parseInt(full.slice(at, at + 2), 16)) as [
    number,
    number,
    number,
  ];
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(hex: string) {
  const [r, g, b] = channels(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.039_28
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours, 1 to 21. */
export function contrastRatio(a: string, b: string) {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort(
    (x, y) => y - x,
  ) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

export const READABLE_CONTRAST = 4.5;
export const NEAR_BLACK = "#111111";
export const WHITE = "#ffffff";

/** White or near-black, whichever reads better on `background`. */
export function textOn(background: string) {
  return contrastRatio(background, WHITE) >=
    contrastRatio(background, NEAR_BLACK)
    ? WHITE
    : NEAR_BLACK;
}

/** `hex` mixed with white: 0 is the colour itself, 1 is white. */
export function tint(hex: string, amount: number) {
  const mix = Math.min(Math.max(amount, 0), 1);
  return `#${channels(hex)
    .map((value) =>
      Math.round(value + (255 - value) * mix)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** What the letterhead page warns about before she saves. */
export type ColorWarning = "mainOnWhite" | "textOnWhite" | "accentOnWhite";

export function colorWarnings(colors: {
  mainColor: string;
  accentColor: string;
  textColor: string;
}): ColorWarning[] {
  const warnings: ColorWarning[] = [];
  // Headings and the Classic rule sit on white paper.
  if (contrastRatio(colors.mainColor, WHITE) < 3) warnings.push("mainOnWhite");
  if (contrastRatio(colors.textColor, WHITE) < READABLE_CONTRAST) {
    warnings.push("textOnWhite");
  }
  if (contrastRatio(colors.accentColor, WHITE) < 1.5) {
    warnings.push("accentOnWhite");
  }
  return warnings;
}

/** A letterhead as stored. Text left empty falls back to the organization. */
export type LetterheadSettings = {
  logoUrl: string;
  logoSize: LetterheadLogoSize;
  displayName: string;
  tagline: string;
  mainColor: string;
  accentColor: string;
  textColor: string;
  headingFont: string;
  bodyFont: string;
  headerStyle: LetterheadHeaderStyle;
  address: string;
  phone: string;
  email: string;
  website: string;
  instagram: string;
  registrationNumber: string;
  footerText: string;
  footerContact: boolean;
  pageNumbers: boolean;
};

export const DEFAULT_LETTERHEAD: LetterheadSettings = {
  accentColor: "#6b7280",
  address: "",
  bodyFont: DEFAULT_FONT,
  displayName: "",
  email: "",
  footerContact: true,
  footerText: "",
  headerStyle: "classic",
  headingFont: DEFAULT_FONT,
  instagram: "",
  logoSize: "medium",
  logoUrl: "",
  mainColor: "#1f2937",
  pageNumbers: true,
  phone: "",
  registrationNumber: "",
  tagline: "",
  textColor: "#111827",
  website: "",
};

export type LetterheadOrganization = {
  name: string;
  imageUrl: string;
  billingEmail: string;
};

/** The letterhead as a document draws it: every fallback filled in. */
export type ResolvedLetterhead = Omit<LetterheadSettings, "headerStyle"> & {
  headerStyle: LetterheadHeaderStyle;
  name: string;
  logo: string;
  /** Contact details in print order, empty ones left out. */
  contact: { kind: ContactKind; value: string }[];
  onMain: string;
  mainTint: string;
};

export type ContactKind =
  | "address"
  | "phone"
  | "email"
  | "website"
  | "instagram"
  | "registrationNumber";

const CONTACT_ORDER: ContactKind[] = [
  "address",
  "phone",
  "email",
  "website",
  "instagram",
  "registrationNumber",
];

/** "@mascotmoments_ng" whether she typed the @ or a full Instagram link. */
export function instagramHandle(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const fromUrl = /instagram\.com\/([^/?#]+)/i.exec(trimmed)?.[1];
  const handle = (fromUrl ?? trimmed).replace(/^@/, "");
  return handle ? `@${handle}` : "";
}

export function resolveLetterhead(
  settings: LetterheadSettings | null,
  organization: LetterheadOrganization,
): ResolvedLetterhead {
  const merged = settings ?? DEFAULT_LETTERHEAD;
  const values: Record<ContactKind, string> = {
    address: merged.address.trim(),
    email: (merged.email || organization.billingEmail).trim(),
    instagram: instagramHandle(merged.instagram),
    phone: merged.phone.trim(),
    registrationNumber: merged.registrationNumber.trim(),
    website: merged.website
      .trim()
      .replace(/^https?:\/\//, "")
      .replace(/\/$/, ""),
  };
  return {
    ...merged,
    contact: CONTACT_ORDER.flatMap((kind) =>
      values[kind] ? [{ kind, value: values[kind] }] : [],
    ),
    logo: merged.logoUrl || organization.imageUrl,
    mainTint: tint(merged.mainColor, 0.92),
    name: merged.displayName.trim() || organization.name,
    onMain: textOn(merged.mainColor),
  };
}
