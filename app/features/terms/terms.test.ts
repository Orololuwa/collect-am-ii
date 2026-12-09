import { describe, expect, test } from "vitest";

import { parseTermsText, sameWording, termsContentSchema } from "./terms";

describe("parseTermsText()", () => {
  test("given: numbered headings with bodies, should: make one clause each", () => {
    const text = `Mascot 'N' Momentz Terms

1. Booking and confirmation
A booking is confirmed only when we have checked availability.
The remaining 30% is due 24 hours before.

2. ₦50,000 refundable security deposit
A refundable security deposit of ₦50,000 is payable separately.`;

    expect(parseTermsText(text)).toEqual([
      {
        body: "A booking is confirmed only when we have checked availability.\nThe remaining 30% is due 24 hours before.",
        heading: "Booking and confirmation",
      },
      {
        body: "A refundable security deposit of ₦50,000 is payable separately.",
        heading: "₦50,000 refundable security deposit",
      },
    ]);
  });

  test("given: clauses written on one numbered line each, should: keep them as bodies", () => {
    expect(
      parseTermsText(
        "1) The customer agrees to a grace period of 10 minutes.\n2) Night surprises cost extra.",
      ),
    ).toEqual([
      {
        body: "The customer agrees to a grace period of 10 minutes.",
        heading: "",
      },
      { body: "Night surprises cost extra.", heading: "" },
    ]);
  });

  test("given: no numbers, should: make a clause per paragraph", () => {
    expect(parseTermsText("First paragraph.\n\nSecond one.")).toEqual([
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
