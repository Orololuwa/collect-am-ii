import { Section, Text } from "@react-email/components";

import {
  EmailButton,
  EmailHighlight,
  EmailLayout,
  EmailText,
} from "~/components/email/email-layout";

type CautionEmailProps = {
  /** Asking for the refund account, or saying the refund went out. */
  kind: "cautionSettlement" | "cautionRefunded";
  customerName: string;
  organizationName: string;
  /** The business's logo, shown at the top. */
  organizationLogoUrl?: string | null;
  /** The business's button colour, from its letterhead. */
  organizationAccentColor?: string | null;
  dealTitle: string;
  held: string;
  deductions: Array<{ reason: string; amount: string }>;
  /** The business attached photos or videos to its deductions. */
  hasEvidence?: boolean;
  /** The business kept the whole caution, so no money is coming back. */
  nothingToRefund?: boolean;
  refund: string;
  /** The bank and masked account the refund went to, once sent. */
  refundedTo?: string;
  reference?: string;
  shareUrl: string;
  appName: string;
};

/** Tells the customer how their caution was settled. */
export function CautionEmail({
  kind,
  customerName,
  organizationName,
  organizationLogoUrl,
  organizationAccentColor,
  dealTitle,
  held,
  deductions,
  hasEvidence = false,
  nothingToRefund = false,
  refund,
  refundedTo,
  reference,
  shareUrl,
  appName,
}: CautionEmailProps) {
  const settling = kind === "cautionSettlement";
  return (
    <EmailLayout
      appName={appName}
      footer={`Reply to this email to reach ${organizationName}.`}
      preview={
        settling
          ? `${organizationName} will refund ${refund} of your caution`
          : nothingToRefund
            ? `${organizationName} settled your caution`
            : `${organizationName} sent your caution refund of ${refund}`
      }
      sender={{
        accentColor: organizationAccentColor,
        logoUrl: organizationLogoUrl,
        name: organizationName,
      }}
    >
      <EmailText>Hi {customerName},</EmailText>
      <EmailText>
        {settling || nothingToRefund
          ? `${organizationName} has settled the caution you paid for ${dealTitle}.`
          : `${organizationName} has sent your caution refund for ${dealTitle}.`}
      </EmailText>
      <Section style={{ margin: "0 0 8px" }}>
        <Text style={{ fontSize: "14px", margin: "0 0 4px" }}>
          Caution held: {held}
        </Text>
        {deductions.map((deduction) => (
          <Text
            key={`${deduction.reason}-${deduction.amount}`}
            style={{ color: "#525252", fontSize: "14px", margin: "0 0 4px" }}
          >
            Kept for {deduction.reason}: {deduction.amount}
          </Text>
        ))}
      </Section>
      {hasEvidence ? (
        <EmailText muted>
          {organizationName} added photos or videos to explain what they kept.
          You'll find them on the deal page.
        </EmailText>
      ) : null}
      <EmailHighlight
        label={settling ? "To be refunded" : "Refunded"}
        value={refund}
      />
      {settling ? (
        <EmailText>
          Tell {organizationName} which account to send it to. It only takes a
          minute.
        </EmailText>
      ) : nothingToRefund ? (
        <EmailText>
          {organizationName} kept the whole caution, so nothing is coming back.
          Each reason is listed above.
        </EmailText>
      ) : (
        <EmailText>
          {refundedTo ? `Sent to ${refundedTo}.` : null}
          {reference ? ` Reference: ${reference}.` : null} Allow a little time
          for it to reach your account.
        </EmailText>
      )}
      <EmailButton href={shareUrl}>
        {settling ? "Give your refund account" : "View the settlement"}
      </EmailButton>
      <EmailText muted>
        If anything looks wrong, reply to this email or send a message from the
        same page.
      </EmailText>
    </EmailLayout>
  );
}
