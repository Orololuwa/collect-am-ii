import { describe, expect, test } from "vitest";

import { parseTermsDocument, sameWording, termsContentSchema } from "./terms";

describe("parseTermsDocument()", () => {
  // Laid out the way text comes out of a PDF: wrapped lines, page markers,
  // a key points list and a signature section at the end.
  const pdfText = `[Page 1]
Mascot Moments — Terms and Conditions
Please read these Terms and Conditions before you book. Your booking is
confirmed only after you accept them.
Key points at a glance
• 70% payment to book; 30% balance due 24 hours before the performance.
• ₦50,000 refundable security deposit, paid separately. A 10-minutes grace
period for waiting time.
1. Booking and confirmation
A booking is confirmed only when Mascot Moments has checked availability
and received the booking payment.
2. Waiting time and delays
The customer agrees to a grace period of
10 minutes for waiting time.
This does not apply to delays caused by Mascot Moments.
[Page 2]
3. Final quotation
The final quotation will itemize the package, except for charges arising from additional services or
time that the customer requests.
Customer acceptance
Typing your full name below serves as your signature.
Customer full name (signature)
Date signed`;

  test("given: a PDF's text, should: read the name, key points and clauses and leave out the rest", () => {
    expect(parseTermsDocument(pdfText)).toEqual({
      clauses: [
        {
          body: "A booking is confirmed only when Mascot Moments has checked availability and received the booking payment.",
          heading: "Booking and confirmation",
        },
        {
          body: "The customer agrees to a grace period of 10 minutes for waiting time.\n\nThis does not apply to delays caused by Mascot Moments.",
          heading: "Waiting time and delays",
        },
        {
          body: "The final quotation will itemize the package, except for charges arising from additional services or time that the customer requests.",
          heading: "Final quotation",
        },
      ],
      keyPoints:
        "• 70% payment to book; 30% balance due 24 hours before the performance.\n• ₦50,000 refundable security deposit, paid separately. A 10-minutes grace period for waiting time.",
      leftOutAcceptance: true,
      leftOutIntro: true,
      name: "Mascot Moments — Terms and Conditions",
    });
  });

  test("given: clauses written on one numbered line each, should: keep them as bodies", () => {
    expect(
      parseTermsDocument(
        "1) The customer agrees to a grace period of 10 minutes.\n2) Night surprises cost extra.",
      ).clauses,
    ).toEqual([
      {
        body: "The customer agrees to a grace period of 10 minutes.",
        heading: "",
      },
      { body: "Night surprises cost extra.", heading: "" },
    ]);
  });

  test("given: a clause number the document wrapped onto the start of a line, should: keep it in the sentence", () => {
    const text = `1. Booking and confirmation
A booking is confirmed only after payment.
2. ₦50,000 refundable security deposit
A refundable security deposit of ₦50,000 is payable separately. It is held to
cover delay deductions (clause 3), approved additional performance time (clause
4) and any other specific deductions expressly agreed in writing. It is not an
additional package fee.
3. Waiting time and delays
The customer agrees to a grace period of 10 minutes.
4. Additional performance time
Extra time is charged per 30 minutes, see clause
3.1 Notice
Extra time must be asked for during the performance.`;

    expect(parseTermsDocument(text).clauses).toEqual([
      {
        body: "A booking is confirmed only after payment.",
        heading: "Booking and confirmation",
      },
      {
        body: "A refundable security deposit of ₦50,000 is payable separately. It is held to cover delay deductions (clause 3), approved additional performance time (clause 4) and any other specific deductions expressly agreed in writing. It is not an additional package fee.",
        heading: "₦50,000 refundable security deposit",
      },
      {
        body: "The customer agrees to a grace period of 10 minutes.",
        heading: "Waiting time and delays",
      },
      {
        body: "Extra time is charged per 30 minutes, see clause 3.1 Notice Extra time must be asked for during the performance.",
        heading: "Additional performance time",
      },
    ]);
  });

  test("given: no numbered lines, should: make a clause per paragraph", () => {
    expect(
      parseTermsDocument("First paragraph.\n\nSecond one.").clauses,
    ).toEqual([
      { body: "First paragraph.", heading: "" },
      { body: "Second one.", heading: "" },
    ]);
  });
});

describe("termsContentSchema", () => {
  test("given: blank clauses, should: drop them", () => {
    const result = termsContentSchema.safeParse({
      clauses: [
        { body: "Body", heading: "One" },
        { body: "", heading: "" },
      ],
      keyPoints: "",
      name: "Booking terms",
    });
    expect(result.success && result.data.clauses).toHaveLength(1);
  });

  test("given: a heading without a body, should: refuse it", () => {
    const result = termsContentSchema.safeParse({
      clauses: [{ body: "", heading: "Lonely" }],
      keyPoints: "",
      name: "Booking terms",
    });
    expect(result.success).toEqual(false);
  });
});

describe("sameWording()", () => {
  test("given: the same text with different spacing, should: be the same", () => {
    expect(
      sameWording(
        { clauses: [{ body: "A ", heading: "B" }], keyPoints: "K" },
        { clauses: [{ body: "A", heading: " B" }], keyPoints: "K " },
      ),
    ).toEqual(true);
  });
});
