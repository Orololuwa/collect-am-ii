import { Section, Text } from "@react-email/components";

import {
  EmailButton,
  EmailLayout,
  EmailText,
} from "~/components/email/email-layout";

type BookingRequestEmailProps = {
  appName: string;
  organizationName: string;
  /** The business's logo, shown at the top. */
  organizationLogoUrl?: string | null;
  formName: string;
  /** Label and answer pairs, already in display order; empty answers left out. */
  details: { label: string; value: string }[];
  bookingUrl: string;
};

/**
 * Tells a member, or an address the business added, that a booking form was
 * filled in. Shows the details the business acts on; the rest is in the app.
 */
export function BookingRequestEmail({
  appName,
  organizationName,
  organizationLogoUrl,
  formName,
  details,
  bookingUrl,
}: BookingRequestEmailProps) {
  const customer =
    details.find((detail) => detail.label === "Customer")?.value ?? "someone";
  return (
    <EmailLayout
      appName={appName}
      footer={`Sent by ${appName} because this address is set to hear about new form responses for ${organizationName}.`}
      preview={`New response from ${customer} on ${formName}`}
      sender={{ logoUrl: organizationLogoUrl, name: organizationName }}
    >
      <EmailText>
        <strong>{customer}</strong> filled in {formName} for {organizationName}.
      </EmailText>
      <Section style={{ margin: "8px 0 24px" }}>
        {details.map((detail) => (
          <Text
            key={detail.label}
            style={{ fontSize: "14px", margin: "0 0 8px" }}
          >
            <span style={{ color: "#6b7280" }}>{detail.label}: </span>
            {detail.value}
          </Text>
        ))}
      </Section>
      <EmailButton href={bookingUrl}>Open the response</EmailButton>
      <EmailText muted>
        Every answer from the form is on the response page. You'll need to sign
        in to {appName} to see it.
      </EmailText>
    </EmailLayout>
  );
}
