import type { TermsClause } from "./terms";
import { parseClauses } from "./terms";
import type { DealDocumentType } from "~/features/deals/deal-documents";
import { DOCUMENT_TYPE_NAMES } from "~/features/deals/deal-documents";
import {
  lookTemplateOf,
  resolveDocumentTemplate,
} from "~/features/deals/document-mapping.server";
import type { LetterheadSnapshot } from "~/features/documents/letterhead";
import {
  contrastRatio,
  fontStack,
  googleFontsUrl,
  parseLetterheadSnapshot,
  READABLE_CONTRAST,
  WHITE,
} from "~/features/documents/letterhead";
import {
  documentLookFor,
  letterheadFooterHtml,
  letterheadHeaderHtml,
  liveLetterhead,
  pageNumbersCss,
  stampHtml,
} from "~/features/documents/letterhead-render.server";
import { generatePDF } from "~/features/templates/shared/utils/pdf-generator.server";
import { prisma } from "~/utils/database.server";

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${escapeHtml(part).replace(/\n/g, "<br>")}</p>`)
    .join("");

/** Who accepted the terms, stamped on the copy sent after acceptance. */
export type TermsAcceptance = {
  name: string;
  acceptedAt: Date;
  /** e.g. "Quote QUO-0004". */
  documentLabel: string;
};

/** The look the terms borrow from the document they go with. */
export type TermsStyle = { accent: string; fontFamily: string };

const DEFAULT_STYLE: TermsStyle = {
  accent: "#18181b",
  fontFamily: "Inter, system-ui, -apple-system, sans-serif",
};

const COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** WCAG contrast of a hex colour against white. */
function contrastOnWhite(hex: string) {
  const full =
    hex.length === 4
      ? hex
          .slice(1)
          .split("")
          .map((digit) => digit + digit)
          .join("")
      : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((at) => {
    const channel = Number.parseInt(full.slice(at, at + 2), 16) / 255;
    return channel <= 0.039_28
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  return 1.05 / (luminance + 0.05);
}

/** The first template colour that reads well as text on white paper. */
export function readableAccent(palette: string[], fallback: string) {
  return (
    palette.find(
      (color) => COLOR.test(color) && contrastOnWhite(color) >= 4.5,
    ) ?? fallback
  );
}
const SAFE_FONT = /^[\w\s,'"-]+$/;

/**
 * How the terms look: with the business's letterhead when it has one (its
 * main colour and fonts), else the accent colour and font of the template
 * the document uses, so the terms match the quote or invoice they go with.
 */
export async function termsLookFor({
  organizationId,
  organization,
  type,
  templateId,
  letterhead,
}: {
  organizationId: string;
  organization: { name: string; imageUrl: string; billingEmail: string };
  type: DealDocumentType;
  templateId: string | null;
  /** The letterhead a sent document kept; looked up when left out. */
  letterhead?: LetterheadSnapshot | null;
}): Promise<{ style: TermsStyle; letterhead: LetterheadSnapshot | null }> {
  try {
    const template = await resolveDocumentTemplate({
      organizationId,
      templateId,
      type,
    });
    // The letterhead the document went out with, else its template's,
    // else the business's letterhead as it is today.
    const snapshot =
      letterhead ??
      (
        await documentLookFor({
          organization,
          organizationId,
          template: lookTemplateOf(template, type),
        })
      ).letterhead ??
      (await liveLetterhead({
        organization,
        organizationId,
        sourceTemplateId: null,
      }));
    if (snapshot) {
      const { mainColor, textColor, bodyFont } = snapshot.letterhead;
      return {
        letterhead: snapshot,
        style: {
          accent:
            contrastRatio(mainColor, WHITE) >= READABLE_CONTRAST
              ? mainColor
              : textColor,
          fontFamily: fontStack(bodyFont),
        },
      };
    }
    // Template palettes start with backgrounds as often as with text
    // colours; the terms need one that reads on white.
    const accent = readableAccent(template.colorPalette, DEFAULT_STYLE.accent);
    const fontFamily = template.globalStyles.fontFamily;
    return {
      letterhead: null,
      style: {
        accent,
        fontFamily:
          fontFamily && SAFE_FONT.test(fontFamily)
            ? fontFamily
            : DEFAULT_STYLE.fontFamily,
      },
    };
  } catch {
    return { letterhead: null, style: DEFAULT_STYLE };
  }
}

/**
 * A set of terms as a printable page: the business's logo and name, the key
 * points, the numbered clauses and, after acceptance, who accepted them and
 * when.
 */
export function renderTermsHtml({
  organization,
  termsName,
  version,
  style = DEFAULT_STYLE,
  acceptance,
  letterhead = null,
}: {
  organization: { name: string; imageUrl: string };
  termsName: string;
  version: {
    version: number;
    createdAt: Date;
    keyPoints: string;
    clauses: TermsClause[];
  };
  style?: TermsStyle;
  acceptance?: TermsAcceptance;
  /** Drawn at the top and bottom instead of the plain logo and name. */
  letterhead?: LetterheadSnapshot | null;
}) {
  const date = (value: Date) =>
    new Intl.DateTimeFormat("en-GB", {
      dateStyle: "long",
      timeZone: "Africa/Lagos",
    }).format(value);
  const logo = /^https:\/\//i.test(organization.imageUrl)
    ? `<img alt="" class="logo" src="${escapeHtml(organization.imageUrl)}">`
    : "";
  const header = letterhead
    ? `<div class="letterhead">${letterheadHeaderHtml(letterhead)}</div>`
    : `<header>${logo}<div class="business">${escapeHtml(organization.name)}</div></header>`;
  const headingFont = letterhead
    ? fontStack(letterhead.letterhead.headingFont)
    : style.fontFamily;
  const clauses = version.clauses
    .map(
      (clause, index) => `
        <section class="clause">
          <h3><span class="number">${index + 1}.</span>${clause.heading ? ` ${escapeHtml(clause.heading)}` : ""}</h3>
          ${paragraphs(clause.body)}
        </section>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(termsName)}</title>
  <style>
    @page { size: A4; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #18181b; font-family: ${style.fontFamily}; font-size: 10.5pt; line-height: 1.55; }
    /* On screen there's no @page margin, so give the preview the same one. */
    @media screen { body { padding: 18mm 16mm; max-width: 210mm; margin: 0 auto; } }
    header { display: flex; align-items: center; gap: 12px; padding-bottom: 14px; border-bottom: 3px solid ${style.accent}; }
    .logo { height: 44px; width: auto; max-width: 160px; object-fit: contain; }
    .business { font-size: 13pt; font-weight: 600; }
    h1 { font-size: 18pt; margin: 22px 0 2px; color: ${style.accent}; }
    .meta { color: #71717a; font-size: 9pt; margin: 0 0 18px; }
    .key-points { background: #f4f4f5; border-radius: 8px; padding: 12px 14px; margin-bottom: 18px; }
    .key-points h2 { font-size: 10.5pt; margin: 0 0 6px; }
    .key-points p { margin: 0 0 4px; }
    .clause { break-inside: avoid; margin-bottom: 12px; }
    .clause h3 { font-size: 11pt; margin: 0 0 4px; }
    .clause .number { color: ${style.accent}; }
    .clause p { margin: 0 0 6px; }
    .acceptance { margin-top: 24px; border: 1.5px solid ${style.accent}; border-radius: 8px; padding: 12px 14px; break-inside: avoid; }
    .acceptance strong { color: ${style.accent}; }
    h1, h2, h3 { font-family: ${headingFont}; }
    .letterhead { margin-bottom: 4px; }
    .letterhead-footer { margin-top: 28px; }
    [data-letterhead] { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    ${letterhead ? pageNumbersCss(letterhead.letterhead) : ""}
  </style>
  ${
    letterhead
      ? `<link rel="stylesheet" href="${escapeHtml(googleFontsUrl([letterhead.letterhead.headingFont, letterhead.letterhead.bodyFont]))}">`
      : ""
  }
</head>
<body>
  ${header}
  <h1>${escapeHtml(termsName)}</h1>
  <p class="meta">Version ${version.version} · ${date(version.createdAt)}</p>
  ${
    version.keyPoints.trim()
      ? `<div class="key-points"><h2>Key points</h2>${paragraphs(version.keyPoints)}</div>`
      : ""
  }
  ${clauses}
  ${
    acceptance
      ? `<div class="acceptance"><strong>Accepted</strong> by ${escapeHtml(acceptance.name)} on ${date(acceptance.acceptedAt)}, with ${escapeHtml(acceptance.documentLabel)} (version ${version.version} of these terms).</div>`
      : ""
  }
  ${
    letterhead && acceptance
      ? stampHtml(letterhead.letterhead, {
          date: acceptance.acceptedAt,
          label: "ACCEPTED",
        })
      : ""
  }
  ${letterhead ? `<div class="letterhead-footer">${letterheadFooterHtml(letterhead)}</div>` : ""}
</body>
</html>`;
}

/** Loads a terms version with its terms' name and the business. */
export async function loadTermsVersion(versionId: string) {
  const version = await prisma.termsVersion.findUnique({
    include: {
      terms: {
        include: {
          organization: {
            select: {
              billingEmail: true,
              id: true,
              imageUrl: true,
              name: true,
            },
          },
        },
      },
    },
    where: { id: versionId },
  });
  if (!version) return null;
  return {
    organization: version.terms.organization,
    termsName: version.terms.name,
    version: {
      clauses: parseClauses(version.clauses),
      createdAt: version.createdAt,
      id: version.id,
      keyPoints: version.keyPoints,
      termsId: version.termsId,
      version: version.version,
    },
  };
}

/** The terms a deal document asks the customer to accept, as a PDF. */
export async function renderDealTermsPdf(documentId: string) {
  const document = await prisma.dealDocument.findUnique({
    include: {
      deal: { select: { organizationId: true } },
      step: { select: { templateId: true, termsVersionId: true } },
      versions: { select: { letterhead: true }, where: { state: "current" } },
    },
    where: { id: documentId },
  });
  const versionId = document?.termsVersionId ?? document?.step.termsVersionId;
  if (!document || !versionId) return null;
  const loaded = await loadTermsVersion(versionId);
  if (!loaded) return null;
  const { style, letterhead } = await termsLookFor({
    // The letterhead the document was sent with, when it was.
    letterhead: parseLetterheadSnapshot(document.versions[0]?.letterhead),
    organization: loaded.organization,
    organizationId: document.deal.organizationId,
    templateId: document.step.templateId,
    type: document.type as DealDocumentType,
  });
  const acceptance =
    document.termsAcceptedAt && document.number
      ? {
          acceptedAt: document.termsAcceptedAt,
          documentLabel: `${DOCUMENT_TYPE_NAMES[document.type as DealDocumentType]} ${document.number}`,
          name: document.acceptedByName,
        }
      : undefined;
  const html = renderTermsHtml({ ...loaded, acceptance, letterhead, style });
  return {
    accepted: Boolean(acceptance),
    filename: `${loaded.termsName}${acceptance ? " (accepted)" : ""}.pdf`,
    pdf: await generatePDF(html),
  };
}
