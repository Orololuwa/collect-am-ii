import { render } from "@react-email/components";

import { maskAccountNumber, parseCautionDeductions } from "./deal-caution";
import { CautionEmail } from "./deal-caution-email";
import { DealDocumentEmail } from "./deal-document-email";
import type { DealDocumentType } from "./deal-documents";
import type { DealEffects } from "./deal-engine.server";
import { renderDealDocument } from "./deal-rendering.server";
import { createDealShareUrl } from "./deal-share-link.server";
import { formatMoney } from "~/features/organizations/dashboard/dashboard-format";
import {
  getDocumentSender,
  sendDocumentEmail,
} from "~/features/templates/shared/utils/email-sender.server";
import { generatePDF } from "~/features/templates/shared/utils/pdf-generator.server";
import { prisma } from "~/utils/database.server";
import { sendEmail } from "~/utils/email.server";

/** Customer-facing names, used in the email and the PDF's file name. */
export const DOCUMENT_TYPE_NAMES = {
  estimate: "Estimate",
  invoice: "Invoice",
  orderConfirmation: "Order confirmation",
  purchaseOrder: "Purchase order",
  quote: "Quote",
  receipt: "Receipt",
  salesOrder: "Sales order",
} as const satisfies Record<DealDocumentType, string>;

/**
 * Emails a sent document to the deal's customer with the PDF attached.
 * Returns false if it couldn't be sent; the deal itself has already moved on.
 */
export async function emailDealDocument({
  documentId,
  idempotencyKey,
  appName,
  replyTo,
}: {
  documentId: string;
  idempotencyKey?: string;
  appName: string;
  replyTo?: string;
}) {
  const document = await prisma.dealDocument.findUnique({
    include: {
      deal: {
        include: {
          customer: true,
          organization: {
            select: { billingEmail: true, imageUrl: true, name: true },
          },
        },
      },
      step: { select: { requiresAcceptance: true } },
      versions: { where: { state: "current" } },
    },
    where: { id: documentId },
  });
  const version = document?.versions[0];
  const customerEmail = document?.deal.customer.email;
  if (!document || !version || !document.number || !customerEmail) {
    return false;
  }
  const rendered = await renderDealDocument({ documentId, mode: "export" });
  if (!rendered) {
    return false;
  }

  const { deal } = document;
  const shareUrl = createDealShareUrl(deal);
  const typeName = DOCUMENT_TYPE_NAMES[document.type as DealDocumentType];
  const total = formatMoney({
    amountMinor: version.totalMinor,
    currency: deal.currency,
    locale: "en",
  });
  const documentLabel = `${typeName.toLowerCase()} ${document.number}`;
  const lowerType = typeName.toLowerCase();
  const { buttonText, onlineNote } = document.step.requiresAcceptance
    ? {
        buttonText: `Review ${lowerType} online`,
        onlineNote:
          "You can also review it online, where you can accept it, ask for changes or send a question.",
      }
    : document.type === "invoice"
      ? {
          buttonText: "View invoice and pay",
          onlineNote:
            "You can also view it online, where you'll find how to pay.",
        }
      : {
          buttonText: `View ${lowerType} online`,
          onlineNote:
            "You can also view it online, along with every document for this deal.",
        };
  const email = (
    <DealDocumentEmail
      appName={appName}
      buttonText={buttonText}
      customerName={deal.customer.name}
      dealTitle={deal.title}
      documentLabel={documentLabel}
      onlineNote={onlineNote}
      sender={{
        logoUrl: deal.organization.imageUrl,
        name: deal.organization.name,
      }}
      shareUrl={shareUrl}
      total={total}
      totalLabel={document.type === "receipt" ? "Amount paid" : "Total"}
    />
  );
  const [html, text] = await Promise.all([
    render(email),
    render(email, { plainText: true }),
  ]);

  try {
    const pdfBuffer = await generatePDF(rendered.html);
    const result = await sendDocumentEmail({
      from: getDocumentSender({
        appName,
        organizationName: deal.organization.name,
      }),
      html,
      idempotencyKey,
      pdfBuffer,
      pdfFilename: `${typeName} ${document.number}.pdf`,
      text,
      // Automatic sends have no person behind them; replies go to the business.
      replyTo: replyTo ?? (deal.organization.billingEmail || undefined),
      subject: `${typeName} ${document.number} from ${deal.organization.name}`,
      to: customerEmail,
    });
    return result.success;
  } catch (error) {
    console.error("Failed to email deal document", documentId, error);
    return false;
  }
}

/** Sends the emails a transition queued. Returns how many failed. */
export async function deliverDealEffects(
  effects: DealEffects,
  options: { appName: string; replyTo?: string },
) {
  let failed = 0;
  for (const email of effects.emails) {
    const sent = await emailDealDocument({ ...email, ...options });
    if (!sent) failed += 1;
  }
  for (const notice of effects.notices) {
    const sent = await emailCautionNotice({ ...notice, ...options });
    if (!sent) failed += 1;
  }
  return failed;
}

/**
 * Emails the customer a caution settlement: asking where to send the refund,
 * or saying it was sent. Returns false if it couldn't be sent.
 */
export async function emailCautionNotice({
  kind,
  stepId,
  appName,
  replyTo,
}: {
  kind: "cautionSettlement" | "cautionRefunded";
  stepId: string;
  appName: string;
  replyTo?: string;
}) {
  const settlement = await prisma.dealCautionSettlement.findUnique({
    include: {
      step: {
        include: {
          deal: {
            include: {
              customer: true,
              organization: {
                select: { billingEmail: true, imageUrl: true, name: true },
              },
            },
          },
        },
      },
    },
    where: { stepId },
  });
  const customerEmail = settlement?.step.deal.customer.email;
  if (!settlement || !customerEmail) {
    return false;
  }
  const { deal } = settlement.step;
  const money = (amountMinor: number) =>
    formatMoney({ amountMinor, currency: deal.currency, locale: "en" });
  const email = (
    <CautionEmail
      appName={appName}
      customerName={deal.customer.name}
      dealTitle={deal.title}
      deductions={parseCautionDeductions(settlement.deductions).map(
        (deduction) => ({
          amount: money(deduction.amountMinor),
          reason: deduction.reason,
        }),
      )}
      hasEvidence={parseCautionDeductions(settlement.deductions).some(
        (deduction) => (deduction.evidence ?? []).length > 0,
      )}
      held={money(settlement.heldMinor)}
      kind={kind}
      nothingToRefund={settlement.refundMinor === 0}
      organizationLogoUrl={deal.organization.imageUrl}
      organizationName={deal.organization.name}
      reference={settlement.refundReference || undefined}
      refund={money(settlement.refundMinor)}
      refundedTo={
        settlement.bankName
          ? `${settlement.bankName} ${maskAccountNumber(settlement.accountNumber)}`
          : undefined
      }
      shareUrl={createDealShareUrl(deal)}
    />
  );
  const [html, text] = await Promise.all([
    render(email),
    render(email, { plainText: true }),
  ]);
  try {
    const result = await sendEmail({
      from: getDocumentSender({
        appName,
        organizationName: deal.organization.name,
      }),
      html,
      idempotencyKey: `${kind}-${stepId}`,
      replyTo: replyTo ?? (deal.organization.billingEmail || undefined),
      subject:
        kind === "cautionSettlement"
          ? `Your caution for ${deal.title}: where should ${deal.organization.name} send it?`
          : settlement.refundMinor === 0
            ? `${deal.organization.name} settled your caution for ${deal.title}`
            : `${deal.organization.name} sent your caution refund`,
      text,
      to: customerEmail,
    });
    return result.status === "success";
  } catch (error) {
    console.error("Failed to email caution notice", stepId, error);
    return false;
  }
}
