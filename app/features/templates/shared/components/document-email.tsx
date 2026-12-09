import { EmailLayout } from "~/components/email/email-layout";

/**
 * A document sent from the template builder: the sender's own message, in
 * the app's email frame. `bodyHtml` must already be sanitized.
 */
export function DocumentEmail({
  bodyHtml,
  subject,
  organizationName,
  organizationLogoUrl,
  appName,
}: {
  bodyHtml: string;
  subject: string;
  organizationName: string;
  /** The business's logo, shown at the top. */
  organizationLogoUrl?: string | null;
  appName: string;
}) {
  return (
    <EmailLayout
      appName={appName}
      footer={`The document is attached as a PDF. Reply to this email to reach ${organizationName}.`}
      preview={subject}
      sender={{ logoUrl: organizationLogoUrl, name: organizationName }}
    >
      <div
        // biome-ignore lint/security/noDangerouslySetInnerHtml: the sender's rich-text message, sanitized by the caller
        dangerouslySetInnerHTML={{ __html: bodyHtml }}
        style={{ color: "#18181b", fontSize: "15px", lineHeight: "24px" }}
      />
    </EmailLayout>
  );
}
