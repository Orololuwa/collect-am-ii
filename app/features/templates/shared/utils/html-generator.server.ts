import {
  generateContractExportHTML,
  generateContractPreviewHTML,
} from "../../contract/utils/html-generator-contract.server";
import {
  generateDeliveryNoteExportHTML,
  generateDeliveryNotePreviewHTML,
} from "../../delivery-note/utils/html-generator-delivery-note.server";
import {
  generateEstimateExportHTML,
  generateEstimatePreviewHTML,
} from "../../estimate/utils/html-generator-estimate.server";
import {
  generateInvoiceExportHTML,
  generateInvoicePreviewHTML,
} from "../../invoice/utils/html-generator-invoice.server";
import {
  generateOrderConfirmationExportHTML,
  generateOrderConfirmationPreviewHTML,
} from "../../order-confirmation/utils/html-generator-order-confirmation.server";
import {
  generatePackingSlipExportHTML,
  generatePackingSlipPreviewHTML,
} from "../../packing-slip/utils/html-generator-packing-slip.server";
import {
  generatePurchaseOrderExportHTML,
  generatePurchaseOrderPreviewHTML,
} from "../../purchase-order/utils/html-generator-purchase-order.server";
import {
  generateQuoteExportHTML,
  generateQuotePreviewHTML,
} from "../../quote/utils/html-generator-quote.server";
import {
  generateReceiptExportHTML,
  generateReceiptPreviewHTML,
} from "../../receipt/utils/html-generator-receipt.server";
import {
  generateResumeExportHTML,
  generateResumePreviewHTML,
} from "../../resume/utils/html-generator-resume.server";
import {
  generateSalesOrderExportHTML,
  generateSalesOrderPreviewHTML,
} from "../../sales-order/utils/html-generator-sales-order.server";
import type { TemplateSection, TemplateType } from "../types";
import { fillSectionGaps } from "./section-gaps";

/** Résumés lay out their sections their own way. */
function laidOut(html: string, templateType: TemplateType) {
  return templateType === "resume" ? html : fillSectionGaps(html);
}

/**
 * Routes to the appropriate HTML generator based on template type
 */
export function generatePreviewHTML(
  sections: TemplateSection[],
  globalStyles: Record<string, string>,
  templateType: TemplateType,
  colorPalette: string[] = [],
): string {
  return laidOut(
    previewHTMLFor(sections, globalStyles, templateType, colorPalette),
    templateType,
  );
}

function previewHTMLFor(
  sections: TemplateSection[],
  globalStyles: Record<string, string>,
  templateType: TemplateType,
  colorPalette: string[],
): string {
  switch (templateType) {
    case "resume":
      return generateResumePreviewHTML(sections, globalStyles, colorPalette);
    case "invoice":
      return generateInvoicePreviewHTML(sections, globalStyles, colorPalette);
    case "receipt":
      return generateReceiptPreviewHTML(sections, globalStyles, colorPalette);
    case "quote":
      return generateQuotePreviewHTML(sections, globalStyles, colorPalette);
    case "estimate":
      return generateEstimatePreviewHTML(sections, globalStyles, colorPalette);
    case "purchase-order":
      return generatePurchaseOrderPreviewHTML(
        sections,
        globalStyles,
        colorPalette,
      );
    case "sales-order":
      return generateSalesOrderPreviewHTML(
        sections,
        globalStyles,
        colorPalette,
      );
    case "order-confirmation":
      return generateOrderConfirmationPreviewHTML(
        sections,
        globalStyles,
        colorPalette,
      );
    case "packing-slip":
      return generatePackingSlipPreviewHTML(
        sections,
        globalStyles,
        colorPalette,
      );
    case "delivery-note":
      return generateDeliveryNotePreviewHTML(
        sections,
        globalStyles,
        colorPalette,
      );
    case "contract":
      return generateContractPreviewHTML(sections, globalStyles, colorPalette);
    default:
      // Fallback for unsupported types - return basic HTML
      return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Template Preview</title>
</head>
<body>
  <div class="template-container">
    <p>Template type "${templateType}" is not yet supported.</p>
  </div>
</body>
</html>
      `.trim();
  }
}

/**
 * Routes to the appropriate HTML generator for export based on template type
 */
export function generateExportHTML(
  sections: TemplateSection[],
  globalStyles: Record<string, string>,
  templateType: TemplateType,
  colorPalette: string[] = [],
): string {
  return laidOut(
    exportHTMLFor(sections, globalStyles, templateType, colorPalette),
    templateType,
  );
}

function exportHTMLFor(
  sections: TemplateSection[],
  globalStyles: Record<string, string>,
  templateType: TemplateType,
  colorPalette: string[],
): string {
  switch (templateType) {
    case "resume":
      return generateResumeExportHTML(sections, globalStyles, colorPalette);
    case "invoice":
      return generateInvoiceExportHTML(sections, globalStyles, colorPalette);
    case "receipt":
      return generateReceiptExportHTML(sections, globalStyles, colorPalette);
    case "quote":
      return generateQuoteExportHTML(sections, globalStyles, colorPalette);
    case "estimate":
      return generateEstimateExportHTML(sections, globalStyles, colorPalette);
    case "purchase-order":
      return generatePurchaseOrderExportHTML(
        sections,
        globalStyles,
        colorPalette,
      );
    case "sales-order":
      return generateSalesOrderExportHTML(sections, globalStyles, colorPalette);
    case "order-confirmation":
      return generateOrderConfirmationExportHTML(
        sections,
        globalStyles,
        colorPalette,
      );
    case "packing-slip":
      return generatePackingSlipExportHTML(
        sections,
        globalStyles,
        colorPalette,
      );
    case "delivery-note":
      return generateDeliveryNoteExportHTML(
        sections,
        globalStyles,
        colorPalette,
      );
    case "contract":
      return generateContractExportHTML(sections, globalStyles, colorPalette);
    default:
      // Fallback for unsupported types - return basic HTML
      return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Template Export</title>
</head>
<body>
  <div class="template-container">
    <p>Template type "${templateType}" is not yet supported.</p>
  </div>
</body>
</html>
      `.trim();
  }
}
