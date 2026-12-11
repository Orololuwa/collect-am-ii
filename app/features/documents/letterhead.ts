/**
 * The letterhead: a business's look on every document it sends. Shared by
 * the server (saving, drawing documents) and the browser (the live preview),
 * so nothing here touches the database.
 */

import { resolveColorReference } from "~/features/templates/shared/utils/color-resolver";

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

/**
 * The colour for table headers and tinted blocks: a light accent (lime,
 * pale pink) works as it is; a strong one is lightened so text reads on it.
 */
export function highlightOf(accent: string) {
  return contrastRatio(accent, WHITE) < 1.6 ? accent : tint(accent, 0.88);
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
  // An empty accent follows the main colour.
  if (colors.accentColor && contrastRatio(colors.accentColor, WHITE) < 1.5) {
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
  /** "" follows the main colour. */
  accentColor: "",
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
  /** Table headers and tinted blocks: a light accent as it is, else a tint of it. */
  highlight: string;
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
    accentColor: merged.accentColor || merged.mainColor,
    contact: CONTACT_ORDER.flatMap((kind) =>
      values[kind] ? [{ kind, value: values[kind] }] : [],
    ),
    logo: merged.logoUrl || organization.imageUrl,
    highlight: highlightOf(merged.accentColor || merged.mainColor),
    name: merged.displayName.trim() || organization.name,
    onMain: textOn(merged.mainColor),
  };
}

/** What a template's palette slot is for, read from its colour. */
export type PaletteRole = "page" | "tint" | "text" | "main" | "accent";

function saturation(hex: string) {
  const [r, g, b] = channels(hex).map((value) => value / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  return max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1));
}

/**
 * Guesses each slot's role. Built-in templates put backgrounds and text in
 * different slots ("#eff6ff, #0F2854, …" or "#1e3a5f, #ffffff, …"), so the
 * colour itself says what it's for: white is the page, other very light
 * colours are tints, the darkest is the main colour (or the text when it's
 * grey), and what's left is the accent.
 */
export function guessPaletteRoles(palette: string[]): PaletteRole[] {
  const hexes = palette.map((color) => normalizeHex(color));
  const darkest = hexes.reduce<number>((best, hex, index) => {
    if (!hex) return best;
    const current = hexes[best];
    return !current || relativeLuminance(hex) < relativeLuminance(current)
      ? index
      : best;
  }, 0);
  return hexes.map((hex, index) => {
    if (!hex) return "accent";
    const luminance = relativeLuminance(hex);
    if (index === darkest && luminance < 0.2) {
      return saturation(hex) < 0.15 ? "text" : "main";
    }
    if (luminance > 0.97) return "page";
    if (luminance > 0.8) return "tint";
    return "accent";
  });
}

/**
 * The palette slots a template uses for its page text ("$colorPalette[1]"
 * in its global `color`), so body text takes the letterhead's text colour
 * rather than its brand colour.
 */
export function textSlotsOf(globalStyles: Record<string, string> = {}) {
  return [globalStyles.color, globalStyles.textColor].flatMap((value) => {
    const slot = /^\$colorPalette\[(\d+)\]$/.exec(value ?? "")?.[1];
    return slot === undefined ? [] : [Number(slot)];
  });
}

/** The template's palette with each slot repainted in the letterhead's colours. */
export function brandPalette(
  palette: string[],
  letterhead: ResolvedLetterhead,
  textSlots: number[] = [],
) {
  // Templates put white text on their accent slot (a header band, a total),
  // so an accent too light for that falls back to the main colour.
  const accent =
    contrastRatio(letterhead.accentColor, WHITE) >= 3
      ? letterhead.accentColor
      : letterhead.mainColor;
  const colors: Record<PaletteRole, string> = {
    accent,
    main: letterhead.mainColor,
    page: WHITE,
    text: letterhead.textColor,
    tint: letterhead.highlight,
  };
  return guessPaletteRoles(palette).map((role, index) =>
    textSlots.includes(index) ? letterhead.textColor : colors[role],
  );
}

/**
 * The header style a template uses: its own choice, else the built-in
 * template it came from (Professional ones use the band, Elegant ones the
 * centred header), else the letterhead's default.
 */
export function headerStyleFor({
  headerStyle,
  sourceTemplateId,
  letterheadDefault,
}: {
  headerStyle: LetterheadHeaderStyle | null;
  sourceTemplateId: string | null;
  letterheadDefault: LetterheadHeaderStyle;
}): LetterheadHeaderStyle {
  if (headerStyle) return headerStyle;
  if (sourceTemplateId?.endsWith("-professional")) return "band";
  if (sourceTemplateId?.endsWith("-simple")) return "classic";
  if (sourceTemplateId?.endsWith("-elegant")) return "centred";
  return letterheadDefault;
}

/** The letterhead as a document was drawn with it, kept on sent versions. */
export type LetterheadSnapshot = {
  letterhead: ResolvedLetterhead;
  headerStyle: LetterheadHeaderStyle;
};

/** Reads a stored snapshot, or null when there isn't a usable one. */
export function parseLetterheadSnapshot(
  value: unknown,
): LetterheadSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const snapshot = value as Partial<LetterheadSnapshot>;
  const letterhead = snapshot.letterhead;
  if (
    !letterhead ||
    typeof letterhead.name !== "string" ||
    !isHexColor(letterhead.mainColor ?? "") ||
    !LETTERHEAD_HEADER_STYLES.includes(
      snapshot.headerStyle as LetterheadHeaderStyle,
    )
  ) {
    return null;
  }
  return snapshot as LetterheadSnapshot;
}

/** What the template editor's letterhead menu shows for a template. */
export type TemplateLetterheadControls = {
  /** Only templates saved in the organization can change these. */
  editable: boolean;
  usesLetterhead: boolean;
  /** The template's own style; null uses `defaultStyle`. */
  headerStyle: LetterheadHeaderStyle | null;
  /** The style it gets without one: Band for Professional, Classic for Simple, Centred for Elegant, else the letterhead's. */
  defaultStyle: LetterheadHeaderStyle;
  letterheadSaved: boolean;
  /** What the editor's page draws: the letterhead in the style the template uses; null when off. */
  canvas: LetterheadSnapshot | null;
};

/**
 * A template's copy of the letterhead in the template's current colours:
 * its brand colour (main, else accent slot) and its text colour, so editing
 * the template's colours recolours its header and footer too.
 */
export function followTemplateColors(
  letterhead: ResolvedLetterhead,
  palette: string[],
  globalStyles: Record<string, string> = {},
): ResolvedLetterhead {
  // The slots the template sets its text in are text, however dark and
  // saturated they are.
  const textSlots = textSlotsOf(globalStyles);
  const roles = guessPaletteRoles(palette).map((role, index) =>
    textSlots.includes(index) ? "text" : role,
  );
  const slot = (role: PaletteRole) => {
    const index = roles.indexOf(role);
    return index === -1 ? null : normalizeHex(palette[index] ?? "");
  };
  const textSlot = textSlots[0];
  const mainColor = slot("main") ?? slot("accent") ?? letterhead.mainColor;
  const textColor =
    (textSlot === undefined ? null : normalizeHex(palette[textSlot] ?? "")) ??
    slot("text") ??
    letterhead.textColor;
  return {
    ...letterhead,
    accentColor: slot("accent") ?? mainColor,
    mainColor,
    highlight: highlightOf(slot("accent") ?? mainColor),
    onMain: textOn(mainColor),
    textColor,
  };
}

/**
 * A template's colours and font started from the letterhead: its palette
 * repainted in the letterhead's colours and its font set to the body font.
 */
export function startFromLetterhead(
  content: { colorPalette: string[]; globalStyles: Record<string, string> },
  letterhead: ResolvedLetterhead,
) {
  return {
    colorPalette: brandPalette(
      content.colorPalette,
      letterhead,
      textSlotsOf(content.globalStyles),
    ),
    globalStyles: {
      ...content.globalStyles,
      fontFamily: fontStack(letterhead.bodyFont),
    },
  };
}

type SectionLike = {
  order: number;
  styles?: {
    visibility?: string;
    backgroundColor?: string;
    background?: string;
  };
  colorPalette?: string[];
  usingGlobalPalette?: boolean;
};

/**
 * Whether a template opens with a coloured block, like the Professional
 * templates' header, so Classic and Centred letterheads sit snug on it.
 */
export function opensWithColourBlock(
  sections: readonly SectionLike[],
  palette: string[],
) {
  const [first] = sections
    .filter((section) => section.styles?.visibility !== "hidden")
    .sort((a, b) => a.order - b.order);
  const raw = first?.styles?.backgroundColor ?? first?.styles?.background;
  if (!first || typeof raw !== "string" || !raw.trim()) return false;
  const sectionPalette =
    first.usingGlobalPalette === false && first.colorPalette
      ? first.colorPalette
      : palette;
  const hex = normalizeHex(resolveColorReference(raw, sectionPalette));
  return hex !== null && contrastRatio(hex, WHITE) > 1.15;
}

/** The colours the letterhead's footer takes from the section above it. */
export type FooterSurface = { background: string; color: string };

/**
 * The footer's colours under a last section with `background` and text
 * `color`: the section's own colours when they read well together, else
 * white or near-black text. Null for a white (or unreadable) background,
 * where the footer keeps its usual look.
 */
export function footerSurface(
  background: string,
  color = "",
): FooterSurface | null {
  const fill = normalizeHex(background);
  if (!fill || contrastRatio(fill, WHITE) <= 1.05) return null;
  const ink = normalizeHex(color);
  return {
    background: fill,
    color: ink && contrastRatio(fill, ink) >= 3 ? ink : textOn(fill),
  };
}
