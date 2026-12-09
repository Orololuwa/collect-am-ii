import type { EmailSender } from "~/components/email/email-layout";
import { EmailLayout, EmailText } from "~/components/email/email-layout";

/**
 * The copy of the terms a customer accepted, sent as soon as they accept,
 * with the stamped PDF attached.
 */
export function AcceptedTermsEmail({
  appName,
  sender,
  customerName,
  termsName,
  documentLabel,
  acceptedOn,
}: {
  appName: string;
  sender: EmailSender;
  customerName: string;
  termsName: string;
  /** e.g. "quote QUO-0004". */
  documentLabel: string;
  acceptedOn: string;
}) {
  return (
    <EmailLayout
      appName={appName}
      footer={`Reply to this email to reach ${sender.name}.`}
      preview={`Your accepted ${termsName} from ${sender.name}`}
      sender={sender}
    >
      <EmailText>Hi {customerName},</EmailText>
      <EmailText>
        Thank you for accepting <strong>{documentLabel}</strong>. Please find
        attached your copy of the {termsName} you accepted on {acceptedOn}.
      </EmailText>
      <EmailText muted>
        Keep it for your records. It shows the version you accepted, your name
        and the date.
      </EmailText>
    </EmailLayout>
  );
}
