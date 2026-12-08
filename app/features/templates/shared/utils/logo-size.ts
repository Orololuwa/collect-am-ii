// Logo height is stored on header sections as `data.logoHeight` (pixels).
// The editor canvas and the HTML/PDF generators both read it, so a logo
// resized in the builder renders at the same size in the exported document.

export const LOGO_HEIGHT_MIN = 24;
export const LOGO_HEIGHT_MAX = 240;
/** Height the builder shows when a section has no saved logo height. */
export const LOGO_HEIGHT_DEFAULT = 48;

export function clampLogoHeight(value: number): number {
  return Math.round(
    Math.min(LOGO_HEIGHT_MAX, Math.max(LOGO_HEIGHT_MIN, value)),
  );
}

/** Returns a valid saved logo height, or undefined when none is set. */
export function readLogoHeight(value: unknown): number | undefined {
  const height = typeof value === "string" ? Number(value) : value;
  if (typeof height !== "number" || !Number.isFinite(height) || height <= 0) {
    return undefined;
  }
  return clampLogoHeight(height);
}

/**
 * Inline style attribute for a logo <img> in generated HTML. Empty when no
 * height was saved, so the generator's own CSS default still applies.
 */
export function logoStyleAttribute(value: unknown): string {
  const height = readLogoHeight(value);
  if (height === undefined) return "";
  return ` style="height:${height}px;max-height:none;width:auto;max-width:100%"`;
}
