import type { TemplateSection } from "../types";
import {
  getSectionColorPalette,
  resolveColorReference,
} from "./color-resolver";

/** The space between two sections on a page. */
export const SECTION_GAP = "2rem";

/**
 * A section's background colour, or "" when it has none, so the space under
 * it can take the same colour.
 */
export function sectionBackground(
  section: Pick<
    TemplateSection,
    "styles" | "usingGlobalPalette" | "colorPalette"
  >,
  colorPalette: string[] = [],
) {
  const raw = section.styles.backgroundColor ?? section.styles.background;
  if (typeof raw !== "string" || !raw.trim()) return "";
  return resolveColorReference(
    raw,
    getSectionColorPalette(
      section.usingGlobalPalette,
      section.colorPalette,
      colorPalette,
    ),
  );
}

const SECTION_OPENING = /<section class="section-[^"]*" style="([^"]*)">/g;

function inlineBackground(style: string) {
  const match = /(?:^|;)\s*background(?:-color)?:\s*([^;]+)/.exec(style);
  return match?.[1]?.trim() ?? "";
}

/**
 * Lays out a generated document's sections edge to edge: the space between
 * two sections takes the colour of the one above it, rather than showing
 * the white page through a margin; a hidden section leaves no hole; and a
 * full-width last section runs on to the bottom of the page, so the page
 * doesn't end in a white strip under a coloured block.
 */
export function fillSectionGaps(html: string) {
  const sections = [...html.matchAll(SECTION_OPENING)].flatMap((match) => {
    const style = match[1] ?? "";
    if (/visibility:\s*hidden/.test(style)) return [];
    const start = match.index;
    const end = html.indexOf("</section>", start);
    if (end === -1) return [];
    return [
      {
        background: inlineBackground(style),
        // An inset block (one with its own margins) keeps its size.
        fills: !/(?:^|;)\s*margin/.test(style),
        openingEnd: start + match[0].length,
        start,
        end: end + "</section>".length,
      },
    ];
  });
  if (sections.length === 0) return html;

  const last = sections.at(-1);
  let result = "";
  let cursor = 0;
  for (const section of sections) {
    if (section === last && section.fills) {
      result += html.slice(cursor, section.start);
      result += html
        .slice(section.start, section.openingEnd)
        .replace("<section ", "<section data-last-section ");
      cursor = section.openingEnd;
    }
    if (section !== last) {
      result += html.slice(cursor, section.end);
      result += `<div class="section-gap" aria-hidden="true" style="height: ${SECTION_GAP};${section.background ? ` background: ${section.background};` : ""}"></div>`;
      cursor = section.end;
    }
  }
  result += html.slice(cursor);

  const styles = `<style data-section-gaps>
  section[class^="section-"] { margin-top: 0; margin-bottom: 0; }
  section[class^="section-"][style*="visibility: hidden"] { display: none; }
  .template-container { display: flex; flex-direction: column; min-height: 297mm; }
  .template-container > .lh-document { display: flex; flex-direction: column; }
  [data-last-section] { flex-grow: 1; }
  .section-gap, [data-last-section] { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
</style>`;
  return result.replace("</head>", `${styles}\n</head>`);
}
