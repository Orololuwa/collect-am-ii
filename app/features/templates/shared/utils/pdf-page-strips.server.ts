import { PDFDocument } from "pdf-lib";
import type { Page } from "puppeteer";

import {
  contrastRatio,
  normalizeHex,
  textOn,
  WHITE,
} from "~/features/documents/letterhead";

/** The page numbers' usual colour, on a white strip. */
const STRIP_INK = "#777777";

/** "rgb(17, 24, 39)" → "#111827"; null for a see-through or unreadable value. */
export function cssColourToHex(value: string): string | null {
  const match =
    /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(
      value.trim(),
    );
  if (!match) return normalizeHex(value);
  const alpha = match[4];
  if (alpha !== undefined) {
    const amount = alpha.endsWith("%")
      ? Number.parseFloat(alpha) / 100
      : Number.parseFloat(alpha);
    if (amount < 0.5) return null;
  }
  return `#${[match[1], match[2], match[3]]
    .map((channel) =>
      Math.min(255, Number(channel)).toString(16).padStart(2, "0"),
    )
    .join("")}`;
}

/**
 * Paper stays white where nothing colours it; the page behind shows only
 * where a page ends early (a block that mustn't split moved on to the next
 * page) and takes the colour at the bottom of that page.
 */
const PAPER = `body, .template-container, .lh-document { background: transparent !important; }
.template-container > :not(.lh-document):not(.lh-stamp-row):not([style*="background"]),
.lh-document > :not([style*="background"]) { background: #ffffff; }`;

/**
 * The CSS a page prints with: behind it, and in the strip under it where
 * its page number prints (when `strip`), the colour at its bottom.
 */
export function pageCss(colour: string | null, strip: boolean) {
  const hex = colour ? normalizeHex(colour) : null;
  const fill = hex && contrastRatio(hex, WHITE) > 1.05 ? hex : null;
  const exact = "-webkit-print-color-adjust: exact; print-color-adjust: exact;";
  const behind = `html { background: ${fill ?? WHITE}; ${exact} }`;
  if (!strip || !fill) return `${PAPER}\n${behind}`;
  const ink = textOn(fill) === WHITE ? WHITE : STRIP_INK;
  const background = `background: ${fill}; ${exact}`;
  return `${PAPER}\n${behind}\n@page { @bottom-left { content: ""; ${background} } @bottom-center { ${background} color: ${ink}; } @bottom-right { content: ""; ${background} } }`;
}

/** Consecutive pages that print with the same CSS, as Puppeteer page ranges. */
export function pageRuns(pages: string[]) {
  const runs: { css: string; range: string }[] = [];
  pages.forEach((css, index) => {
    const page = index + 1;
    const last = runs.at(-1);
    if (last && last.css === css) {
      last.range = `${last.range.split("-")[0]}-${page}`;
    } else {
      runs.push({ css, range: String(page) });
    }
  });
  return runs;
}

/**
 * Gets a generated document ready to print: its last page is filled down
 * to the bottom (so the last section runs on to it, rather than ending in
 * white), and each page's CSS worked out from the colour at its bottom (see
 * `pageCss`; `data-page-strip` on <html> when page numbers print in a strip
 * under each page). Null for a page the generators didn't make.
 */
export async function preparePages(page: Page): Promise<string[] | null> {
  const setup = await page.evaluate(() => ({
    document: document.querySelector(".template-container") !== null,
    strip: document.documentElement.hasAttribute("data-page-strip"),
  }));
  if (!setup.document) return null;
  await page.emulateMediaType("print");

  // A4 is 297mm; the strip takes 10mm of it.
  const pageMm = setup.strip ? 287 : 297;
  const bottoms = await page.evaluate((pageMm) => {
    const pageHeight = (pageMm * 96) / 25.4;
    const container = document.querySelector<HTMLElement>(
      ".template-container",
    );
    if (!container) return [];

    // Lay the document out in page-high columns: Chrome breaks columns the
    // way it breaks printed pages (keeping blocks that mustn't split
    // together), so each column shows what will be on that page.
    const width = container.getBoundingClientRect().width;
    const columns = document.createElement("div");
    columns.style.cssText = `height: ${pageHeight}px; width: ${width}px; column-width: ${width}px; column-gap: 0; column-fill: auto;`;
    container.before(columns);
    columns.append(container);
    const box = columns.getBoundingClientRect();
    const left = box.left + window.scrollX;
    const top = box.top + window.scrollY;
    const pages = Math.max(1, Math.round(columns.scrollWidth / width));

    const colourAt = (x: number, y: number) => {
      window.scrollTo(Math.max(0, x - 100), Math.max(0, y - 100));
      let node = document.elementFromPoint(
        x - window.scrollX,
        y - window.scrollY,
      );
      while (node && node !== document.documentElement) {
        const colour = getComputedStyle(node).backgroundColor;
        if (
          colour &&
          colour !== "transparent" &&
          !/^rgba\(.*,\s*0\)$/.test(colour)
        ) {
          return colour;
        }
        node = node.parentElement;
      }
      return "";
    };

    // How far down the last page the document reaches.
    const lastLeft = left + (pages - 1) * width;
    let reach = 0;
    for (const element of container.querySelectorAll("*")) {
      for (const rect of element.getClientRects()) {
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.left + window.scrollX < lastLeft - 1) continue;
        reach = Math.max(reach, rect.bottom + window.scrollY - top);
      }
    }

    // The colour at the bottom of each page, from its left edge; on the
    // last page, of whatever ends the document there.
    const colours = Array.from({ length: pages }, (_, index) =>
      index === pages - 1
        ? colourAt(lastLeft + 2, top + Math.max(1, reach - 2))
        : colourAt(left + index * width + 2, top + pageHeight - 4),
    );

    columns.before(container);
    columns.remove();
    window.scrollTo(0, 0);

    // Fill the rest of the last page, so the last section runs on to the
    // bottom (a little short, to keep off a blank extra page; the page
    // behind takes its colour, so that sliver doesn't show).
    const spare = pageHeight - reach;
    if (spare > 3) {
      container.style.minHeight = `${container.getBoundingClientRect().height + spare - 2}px`;
    }
    return colours;
  }, pageMm);
  await page.evaluate(() => window.scrollTo(0, 0));
  return bottoms.map((colour) => pageCss(cssColourToHex(colour), setup.strip));
}

/**
 * Prints `page` with each run of pages under its own CSS, and joins the
 * parts into one PDF.
 */
export async function printPages(
  page: Page,
  pages: string[],
  print: (options: { pageRanges?: string }) => Promise<Uint8Array>,
) {
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.id = "page-look";
    document.head.append(style);
  });
  const setCss = (css: string) =>
    page.evaluate((css) => {
      const style = document.getElementById("page-look");
      if (style) style.textContent = css;
    }, css);

  const runs = pageRuns(pages);
  const [only] = runs;
  if (runs.length === 1 && only) {
    await setCss(only.css);
    return print({});
  }

  const merged = await PDFDocument.create();
  for (const run of runs) {
    await setCss(run.css);
    const part = await PDFDocument.load(await print({ pageRanges: run.range }));
    const copied = await merged.copyPages(part, part.getPageIndices());
    for (const one of copied) merged.addPage(one);
  }
  return merged.save();
}
