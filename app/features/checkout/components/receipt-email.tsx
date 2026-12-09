import {
  EmailButton,
  EmailHeading,
  EmailHighlight,
  EmailLayout,
  EmailText,
} from "~/components/email/email-layout";

/** The email a customer gets with the receipt for a checkout payment. */
export function ReceiptEmail({
  storeName,
  storeLogoUrl,
  receiptNumber,
  amount,
  receiptUrl,
  appName,
}: {
  storeName: string;
  /** The business's logo, shown at the top. */
  storeLogoUrl?: string | null;
  receiptNumber: string;
  amount: string;
  receiptUrl: string;
  appName: string;
}) {
  return (
    <EmailLayout
      appName={appName}
      preview={`Your receipt ${receiptNumber} from ${storeName}`}
      sender={{ logoUrl: storeLogoUrl, name: storeName }}
    >
      <EmailHeading>Thanks for your payment</EmailHeading>
      <EmailText>
        {storeName} received your payment. Please find attached your receipt{" "}
        <strong>{receiptNumber}</strong>.
      </EmailText>
      <EmailHighlight label="Amount paid" value={amount} />
      <EmailText>You can also view it online.</EmailText>
      <EmailButton href={receiptUrl}>View receipt online</EmailButton>
    </EmailLayout>
  );
}
