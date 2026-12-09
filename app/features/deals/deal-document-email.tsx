import type { EmailSender } from "~/components/email/email-layout";
import {
  EmailButton,
  EmailHighlight,
  EmailLayout,
  EmailText,
} from "~/components/email/email-layout";

type DealDocumentEmailProps = {
  customerName: string;
  /** The business, shown at the top of the email with its logo. */
  sender: EmailSender;
  /** e.g. "invoice INV-0004". */
  documentLabel: string;
  dealTitle: string;
  /** "Total", or "Amount paid" on a receipt. */
  totalLabel: string;
  total: string;
  shareUrl: string;
  buttonText: string;
  /** What the customer can do with it online, after the attachment. */
  onlineNote: string;
  /** Said when the terms and conditions are attached as well. */
  termsNote?: string;
  appName: string;
};

/**
 * The email a customer gets with each deal document: the PDF attached, and
 * the deal's page to view it online.
 */
export function DealDocumentEmail({
  customerName,
  sender,
  documentLabel,
  dealTitle,
  totalLabel,
  total,
  shareUrl,
  buttonText,
  onlineNote,
  termsNote,
  appName,
}: DealDocumentEmailProps) {
  return (
    <EmailLayout
      appName={appName}
      footer={`Reply to this email to reach ${sender.name}.`}
      preview={`${documentLabel} from ${sender.name} · ${total}`}
      sender={sender}
    >
      <EmailText>Hi {customerName},</EmailText>
      <EmailText>
        Please find attached <strong>{documentLabel}</strong> for {dealTitle}.
      </EmailText>
      <EmailHighlight label={totalLabel} value={total} />
      {termsNote ? <EmailText>{termsNote}</EmailText> : null}
      <EmailText>{onlineNote}</EmailText>
      <EmailButton href={shareUrl}>{buttonText}</EmailButton>
    </EmailLayout>
  );
}
