import { renderToStaticMarkup } from "react-dom/server";

import {
  LetterheadFooter,
  LetterheadHeader,
} from "./components/letterhead-parts";
import type {
  LetterheadOrganization,
  LetterheadSnapshot,
  ResolvedLetterhead,
  TemplateLetterheadControls,
} from "./letterhead";
import {
  contrastRatio,
  fontStack,
  footerSurface,
  googleFontsUrl,
  headerStyleFor,
  opensWithColourBlock,
  resolveLetterhead,
  startFromLetterhead,
  WHITE,
} from "./letterhead";
import { retrieveLetterhead } from "./letterhead.server";
import { getTemplateById } from "~/features/templates/shared/templates";
import { lastSectionLook } from "~/features/templates/shared/utils/section-gaps";
import { prisma } from "~/utils/database.server";

/**
 * Each template's own company block (logo, name, address). The letterhead
 * replaces it, so it's hidden; the template keeps the document's own
 * details. Contracts name both parties in the body and have none.
 */
const COMPANY_BLOCKS: Record<string, string> = {
  "delivery-note": ".dn-company-info",
  estimate: ".estimate-company-info",
  invoice: ".invoice-company-info",
  "order-confirmation": ".oc-company-info",
  "packing-slip": ".ps-company-info",
  "purchase-order": ".po-company-info",
  quote: ".quote-company-info",
  receipt: ".receipt-store-info",
  "sales-order": ".so-company-info",
};

/** "PAID" on receipts, "ACCEPTED" once the customer accepts. */
export type DocumentStamp = { label: "PAID" | "ACCEPTED"; date: Date };

/** Builder template types that are business documents, so carry a letterhead. */
export const LETTERHEAD_TEMPLATE_TYPES = new Set([
  ...Object.keys(COMPANY_BLOCKS),
  "contract",
  // Deal document types, for templates resolved by deals.
  "orderConfirmation",
  "salesOrder",
  "purchaseOrder",
  "packingSlip",
  "deliveryNote",
]);

/**
 * The organization's letterhead as it is today, with the header style a
 * template made from `sourceTemplateId` starts with. Null until it's saved.
 */
export async function liveLetterhead({
  organizationId,
  organization,
  sourceTemplateId,
}: {
  organizationId: string;
  organization: LetterheadOrganization;
  sourceTemplateId: string | null;
}): Promise<LetterheadSnapshot | null> {
  const settings = await retrieveLetterhead(organizationId);
  if (!settings) return null;
  return {
    headerStyle: headerStyleFor({
      headerStyle: null,
      letterheadDefault: settings.headerStyle,
      sourceTemplateId,
    }),
    letterhead: resolveLetterhead(settings, organization),
  };
}

/** How a document is drawn: its colours, styles and letterhead. */
export type DocumentLook = {
  colorPalette: string[];
  globalStyles: Record<string, string>;
  letterhead: LetterheadSnapshot | null;
};

export type LookTemplate = {
  type: string;
  colorPalette: string[];
  globalStyles: Record<string, string>;
  /** A built-in template the organization hasn't saved: drawn as a new one would start. */
  builtIn: boolean;
  /** The built-in template it is or came from. */
  sourceTemplateId: string | null;
  usesLetterhead: boolean;
  headerStyle: LetterheadSnapshot["headerStyle"] | null;
  /** The template's own copy of the letterhead. */
  letterhead: unknown;
};

/**
 * The palette whose slots say what each colour is for: the built-in
 * template the template came from, when it has the same slots, else the
 * template's own palette.
 */
function rolePaletteOf(template: LookTemplate) {
  const starter = template.sourceTemplateId
    ? getTemplateById(template.sourceTemplateId)
    : undefined;
  return starter && starter.colorPalette.length === template.colorPalette.length
    ? starter.colorPalette
    : template.colorPalette;
}

/**
 * What a template's documents look like. A template that uses the
 * letterhead takes everything from it as it is today (colours, font, logo,
 * details), in its own header style; the letterhead decides, so changing it
 * changes them all. Templates without it keep their own look.
 */
export async function documentLookFor({
  organizationId,
  organization,
  template,
}: {
  organizationId: string;
  organization: LetterheadOrganization;
  template: LookTemplate;
}): Promise<DocumentLook> {
  const plain: DocumentLook = {
    colorPalette: template.colorPalette,
    globalStyles: template.globalStyles,
    letterhead: null,
  };
  if (!LETTERHEAD_TEMPLATE_TYPES.has(template.type)) return plain;
  if (!template.builtIn && !template.usesLetterhead) return plain;
  const live = await liveLetterhead({
    organization,
    organizationId,
    sourceTemplateId: template.sourceTemplateId,
  });
  if (!live) return plain;
  return {
    ...startFromLetterhead(
      {
        colorPalette: rolePaletteOf(template),
        globalStyles: template.globalStyles,
      },
      live.letterhead,
    ),
    letterhead: {
      ...live,
      headerStyle: template.headerStyle ?? live.headerStyle,
    },
  };
}

/**
 * A new template's starting colours, font and letterhead copy, from the
 * letterhead as it is today. Unchanged when there's no letterhead yet.
 */
export async function letterheadStartFor({
  organizationId,
  type,
  sourceTemplateId,
  content,
}: {
  organizationId: string;
  /** The builder template type or the Prisma one. */
  type: string;
  sourceTemplateId: string | null;
  content: { colorPalette: string[]; globalStyles: Record<string, string> };
}) {
  const unchanged = { ...content, letterhead: null, usesLetterhead: false };
  if (!LETTERHEAD_TEMPLATE_TYPES.has(type)) return unchanged;
  const organization = await prisma.organization.findUnique({
    select: { billingEmail: true, imageUrl: true, name: true },
    where: { id: organizationId },
  });
  if (!organization) return unchanged;
  const live = await liveLetterhead({
    organization,
    organizationId,
    sourceTemplateId,
  });
  if (!live) return unchanged;
  return {
    ...startFromLetterhead(content, live.letterhead),
    letterhead: live,
    usesLetterhead: true,
  };
}

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({
        '"': "&quot;",
        "&": "&amp;",
        "'": "&#039;",
        "<": "&lt;",
        ">": "&gt;",
      })[char] ?? char,
  );

function stampDate(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Africa/Lagos",
    year: "numeric",
  }).format(date);
}

/**
 * The business name drawn as a rubber stamp in the main colour, with what
 * it certifies and when. No image to upload; it reads from the letterhead.
 */
export function stampHtml(
  letterhead: ResolvedLetterhead,
  stamp: DocumentStamp,
) {
  // A pale main colour wouldn't show on paper; the text colour always does.
  const ink =
    contrastRatio(letterhead.mainColor, WHITE) >= 3
      ? letterhead.mainColor
      : letterhead.textColor;
  return `<div class="lh-stamp-row" style="display:flex;justify-content:flex-end;padding:12px 48px 8px;break-inside:avoid;">
  <div data-letterhead="stamp" style="border:3px double ${ink};border-radius:10px;color:${ink};font-family:${escapeHtml(fontStack(letterhead.headingFont))};opacity:0.88;padding:8px 18px;text-align:center;transform:rotate(-5deg);">
    <div style="font-size:12px;font-weight:800;letter-spacing:0.18em;">${stamp.label}</div>
    <div style="font-size:15px;font-weight:700;line-height:1.2;max-width:220px;">${escapeHtml(letterhead.name)}</div>
    <div style="font-size:10px;letter-spacing:0.06em;">${escapeHtml(stampDate(stamp.date).toUpperCase())}</div>
  </div>
</div>`;
}

/**
 * Puts the letterhead on a document a template's generator drew: its header
 * at the top, the footer at the bottom of the page, its fonts throughout,
 * and the stamp when there is one. In a PDF, page numbers go in the page
 * margin so every page gets one.
 */
export function wrapWithLetterhead(
  html: string,
  snapshot: LetterheadSnapshot,
  {
    templateType,
    mode,
    stamp,
    snug = false,
  }: {
    /** The builder's template type, e.g. "invoice" or "order-confirmation". */
    templateType: string;
    mode: "preview" | "export";
    stamp?: DocumentStamp | null;
    /** The document opens with a coloured block (see `opensWithColourBlock`). */
    snug?: boolean;
  },
) {
  const { letterhead, headerStyle } = snapshot;
  const header = renderToStaticMarkup(
    <LetterheadHeader
      headerStyle={headerStyle}
      letterhead={letterhead}
      snug={snug}
    />,
  );
  const pageNumbersInMargin = mode === "export" && letterhead.pageNumbers;
  const lastLook = lastSectionLook(html);
  const surface = lastLook
    ? footerSurface(lastLook.background, lastLook.color)
    : null;
  const footer = renderToStaticMarkup(
    <LetterheadFooter
      headerStyle={headerStyle}
      letterhead={letterhead}
      showPageNumbers={mode === "preview" && letterhead.pageNumbers}
      surface={surface}
    />,
  );
  const companyBlock = COMPANY_BLOCKS[templateType];
  const body = fontStack(letterhead.bodyFont);
  const styles = `
<link rel="stylesheet" href="${escapeHtml(googleFontsUrl([letterhead.headingFont, letterhead.bodyFont]))}">
<style data-letterhead="styles">
  .template-container { display: flex; flex-direction: column; min-height: ${pageNumbersInMargin ? "287mm" : "297mm"}; }
  .lh-document { flex: 1 0 auto; }
  ${companyBlock ? `${companyBlock} { display: none !important; }` : ""}
  /* Without its company block, the template's details sit on the right. */
  [class$="-header-content"] { justify-content: flex-end !important; }
  [class$="-header-content"] > * { text-align: right; }
  [data-letterhead] { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  ${
    // The line items' header row takes the letterhead's highlight.
    letterhead.highlight
      ? `table[class$="-items-table"] thead tr, table[class$="-items-table"] thead th { background: ${letterhead.highlight} !important; color: ${letterhead.textColor} !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }`
      : ""
  }
  ${
    pageNumbersInMargin
      ? `@page { margin-bottom: 10mm; @bottom-center { content: "Page " counter(page) " of " counter(pages); color: #777777; font-family: ${body}; font-size: 8pt; } }`
      : ""
  }
  ${surface ? `.lh-stamp-row { background: ${surface.background}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }` : ""}
</style>`;

  const opening = '<div class="template-container">';
  const start = html.indexOf(opening);
  const end = html.lastIndexOf("</body>");
  const containerEnd = start === -1 ? -1 : html.lastIndexOf("</div>", end);
  if (start === -1 || containerEnd === -1 || containerEnd < start) {
    // Not a document the generators made; leave it as it is.
    return html;
  }
  const inside = html.slice(start + opening.length, containerEnd);
  // The strip under each PDF page, where the page numbers print, takes the
  // colour at the bottom of that page (see generatePDF).
  const head = pageNumbersInMargin
    ? html.slice(0, start).replace(/<html([^>]*)>/, "<html$1 data-page-strip>")
    : html.slice(0, start);
  return [
    head.replace("</head>", `${styles}\n</head>`),
    opening,
    header,
    `<div class="lh-document">${inside}</div>`,
    stamp ? stampHtml(letterhead, stamp) : "",
    footer,
    html.slice(containerEnd),
  ].join("");
}

/** Renders a document with its letterhead, or as it is without one. */
export function withLetterhead(
  html: string,
  snapshot: LetterheadSnapshot | null,
  options: Parameters<typeof wrapWithLetterhead>[2],
) {
  return snapshot ? wrapWithLetterhead(html, snapshot, options) : html;
}

/**
 * A template drawn on its own (thumbnails, the editor's preview and export)
 * the way its documents will look: a saved template with its own copy of
 * the letterhead, a built-in one as a new template would start.
 */
export async function renderTemplateWithLetterhead({
  organization,
  template,
  sections,
  mode,
  render,
}: {
  organization: LetterheadOrganization & { id: string };
  template: {
    id: string;
    type: string;
    colorPalette: string[];
    globalStyles: Record<string, string>;
  };
  /** The sections it's drawn with, to see whether it opens with a coloured block. */
  sections: Parameters<typeof opensWithColourBlock>[0];
  mode: "preview" | "export";
  /** The generator call, given the colours and styles to draw with. */
  render: (look: {
    colorPalette: string[];
    globalStyles: Record<string, string>;
  }) => string;
}) {
  const saved = await prisma.template.findFirst({
    select: {
      headerStyle: true,
      letterhead: true,
      sourceTemplateId: true,
      usesLetterhead: true,
    },
    where: { id: template.id, organizationId: organization.id },
  });
  const look = await documentLookFor({
    organization,
    organizationId: organization.id,
    template: {
      ...template,
      builtIn: saved === null,
      headerStyle: saved?.headerStyle ?? null,
      letterhead: saved?.letterhead ?? null,
      sourceTemplateId: saved ? saved.sourceTemplateId : template.id,
      usesLetterhead: saved?.usesLetterhead ?? true,
    },
  });
  return withLetterhead(render(look), look.letterhead, {
    mode,
    snug: opensWithColourBlock(sections, look.colorPalette),
    templateType: template.type,
  });
}

/** The letterhead's header alone, for pages the generators don't draw. */
export function letterheadHeaderHtml(snapshot: LetterheadSnapshot) {
  return renderToStaticMarkup(
    <LetterheadHeader
      headerStyle={snapshot.headerStyle}
      letterhead={snapshot.letterhead}
    />,
  );
}

/** The letterhead's footer alone; page numbers go in the PDF margin. */
export function letterheadFooterHtml(snapshot: LetterheadSnapshot) {
  return renderToStaticMarkup(
    <LetterheadFooter
      headerStyle={snapshot.headerStyle}
      letterhead={snapshot.letterhead}
      showPageNumbers={false}
    />,
  );
}

/** The CSS rule that prints "Page 1 of 2" at the foot of every PDF page. */
export function pageNumbersCss(letterhead: ResolvedLetterhead) {
  return letterhead.pageNumbers
    ? `@page { @bottom-center { content: "Page " counter(page) " of " counter(pages); color: #777777; font-family: ${fontStack(letterhead.bodyFont)}; font-size: 8pt; } }`
    : "";
}

export async function templateLetterheadControls({
  organizationId,
  template,
}: {
  organizationId: string;
  template: { id: string; type: string };
}): Promise<TemplateLetterheadControls | null> {
  if (!LETTERHEAD_TEMPLATE_TYPES.has(template.type)) return null;
  const [saved, letterhead] = await Promise.all([
    prisma.template.findFirst({
      select: {
        headerStyle: true,
        letterhead: true,
        sourceTemplateId: true,
        usesLetterhead: true,
      },
      where: { id: template.id, organizationId },
    }),
    retrieveLetterhead(organizationId),
  ]);
  const organization = await prisma.organization.findUnique({
    select: { billingEmail: true, imageUrl: true, name: true },
    where: { id: organizationId },
  });
  const live = organization
    ? await liveLetterhead({
        organization,
        organizationId,
        sourceTemplateId: saved ? saved.sourceTemplateId : template.id,
      })
    : null;
  const usesIt = saved ? saved.usesLetterhead : true;
  const canvas =
    live && usesIt
      ? { ...live, headerStyle: saved?.headerStyle ?? live.headerStyle }
      : null;
  return {
    canvas,
    defaultStyle:
      live?.headerStyle ??
      headerStyleFor({
        headerStyle: null,
        letterheadDefault: letterhead?.headerStyle ?? "classic",
        sourceTemplateId: saved ? saved.sourceTemplateId : template.id,
      }),
    editable: saved !== null,
    headerStyle: saved?.headerStyle ?? null,
    letterheadSaved: letterhead !== null,
    usesLetterhead: saved ? saved.usesLetterhead : letterhead !== null,
  };
}
