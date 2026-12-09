import { render } from "@react-email/components";
import { describe, expect, test } from "vitest";

import { BookingRequestEmail } from "~/features/bookings/booking-request-email";
import { ReceiptEmail } from "~/features/checkout/components/receipt-email";
import { DealDocumentEmail } from "~/features/deals/deal-document-email";
import { DocumentEmail } from "~/features/templates/shared/components/document-email";
import { AcceptedTermsEmail } from "~/features/terms/accepted-terms-email";

describe("app emails", () => {
  test("given: a sender's message, should: render it inside the layout with the logo", async () => {
    const html = await render(
      <DocumentEmail
        appName="CollectAm"
        bodyHtml="<p>Please find our <strong>invoice</strong> attached.</p>"
        organizationName="Studio"
        subject="Invoice INV-0042"
      />,
    );

    expect(html).toContain("<strong>invoice</strong>");
    // No logo: the business's initials at the top, the app's logo at the bottom.
    expect(html).toContain(">S</p>");
    expect(html).toContain("Powered by");
    expect(html).toContain("collectam-logo-email");
    expect(html).toContain("Reply to this email to reach Studio");
  });

  test("given: a deal document from a business with a logo, should: show its logo, point to the attachment and leave out the raw link", async () => {
    const email = (
      <DealDocumentEmail
        appName="CollectAm"
        buttonText="View receipt online"
        customerName="Emmanuel"
        dealTitle="End-of-Year Staff Appreciation"
        documentLabel="receipt RCP-0020"
        onlineNote="You can also view it online, along with every document for this deal."
        sender={{
          logoUrl: "https://res.cloudinary.com/demo/mascot-logo.png",
          name: "Mascot 'N' Momentz",
        }}
        shareUrl="https://app.example.com/d/abc"
        total="₦432,500.00"
        totalLabel="Amount paid"
      />
    );
    const html = await render(email);
    const text = await render(email, { plainText: true });

    expect(html).toContain("https://res.cloudinary.com/demo/mascot-logo.png");
    expect(text).toContain("Please find attached receipt RCP-0020");
    expect(text).toContain("Amount paid");
    expect(text).toContain("Powered by");
    expect(text).not.toContain("doesn't work");
    // Plain text still needs the link once, next to the button's words.
    expect(text.match(/https:\/\/app\.example\.com\/d\/abc/g)).toHaveLength(1);
  });

  test("given: a logo that isn't an https address, should: fall back to initials", async () => {
    const html = await render(
      <DealDocumentEmail
        appName="CollectAm"
        buttonText="View invoice and pay"
        customerName="Tolu"
        dealTitle="Surprise"
        documentLabel="invoice INV-0001"
        onlineNote="You can also view it online, where you'll find how to pay."
        sender={{ logoUrl: "/uploads/logo.png", name: "Mascot Moments" }}
        shareUrl="https://app.example.com/d/abc"
        total="₦295,000.00"
        totalLabel="Total"
      />,
    );

    expect(html).not.toContain("/uploads/logo.png");
    expect(html).toContain(">MM</p>");
  });

  test("given: a receipt, should: link to it with a button and in plain text", async () => {
    const email = (
      <ReceiptEmail
        amount="₦25,500.00"
        appName="CollectAm"
        receiptNumber="RCP-2026-A1B2C3"
        receiptUrl="https://example.com/receipts/abc"
        storeName="Studio"
      />
    );

    expect(await render(email)).toContain(
      'href="https://example.com/receipts/abc"',
    );
    expect(await render(email, { plainText: true })).toContain(
      "https://example.com/receipts/abc",
    );
  });

  test("given: accepted terms, should: come from the business and point to the attached copy", async () => {
    const text = await render(
      <AcceptedTermsEmail
        acceptedOn="9 December 2026"
        appName="CollectAm"
        customerName="Tolu"
        documentLabel="quote QUO-0004"
        sender={{ logoUrl: null, name: "Mascot 'N' Momentz" }}
        termsName="Booking terms"
      />,
      { plainText: true },
    );

    expect(text).toContain("Mascot 'N' Momentz");
    expect(text).toContain(
      "Please find attached your copy of the Booking terms you accepted on 9 December 2026",
    );
    expect(text).toContain("Powered by");
  });

  test("given: a new booking, should: show the business at the top and the app at the bottom", async () => {
    const html = await render(
      <BookingRequestEmail
        appName="CollectAm"
        bookingUrl="https://app.example.com/b/1"
        details={[{ label: "Customer", value: "Tolu" }]}
        formName="Booking form"
        organizationLogoUrl="https://res.cloudinary.com/demo/mascot.png"
        organizationName="Mascot 'N' Momentz"
      />,
    );

    expect(html).toContain("https://res.cloudinary.com/demo/mascot.png");
    expect(html).toContain("Powered by");
  });
});
