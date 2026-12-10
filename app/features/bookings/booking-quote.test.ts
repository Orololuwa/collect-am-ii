import { describe, expect, test } from "vitest";

import type { BookingAnswer } from "./booking-fields";
import type { QuoteMap } from "./booking-quote";
import { countInAnswer, parseQuoteMap, quoteBooking } from "./booking-quote";

const answers: BookingAnswer[] = [
  {
    answer: "Unforgettable Moment — ₦350,000 (30 minutes)",
    itemId: "pkg",
    question: "Which package would you like to book?",
  },
  { answer: "2", itemId: "mascots", question: "Additional mascots" },
  { answer: "Red, Gold", itemId: "colours", question: "Balloon colours" },
];

const map: QuoteMap = {
  cautionMinor: 5_000_000,
  rules: [
    {
      itemId: "pkg",
      kind: "answer",
      productId: "mini",
      text: "Mini Love Surprise",
    },
    {
      itemId: "pkg",
      kind: "answer",
      productId: "unforgettable",
      text: "unforgettable moment",
    },
    { itemId: "mascots", kind: "count", productId: "extra-mascot" },
    { kind: "after", productId: "night-fee", time: "19:00" },
  ],
};

describe("quoteBooking()", () => {
  test("given: a package, extra mascots and an evening start, should: add the package, the mascots and the night fee", () => {
    const quote = quoteBooking({ answers, eventTime: "7:30 PM", map });

    expect(
      quote.lines.map(({ productId, quantity }) => ({ productId, quantity })),
    ).toEqual([
      { productId: "unforgettable", quantity: 1 },
      { productId: "extra-mascot", quantity: 2 },
      { productId: "night-fee", quantity: 1 },
    ]);
    expect(quote.cautionMinor).toEqual(5_000_000);
    expect(quote.unmatched).toEqual([]);
  });

  test("given: an afternoon start and no extra mascots, should: add only the package", () => {
    const quote = quoteBooking({
      answers: answers.map((answer) =>
        answer.itemId === "mascots" ? { ...answer, answer: "None" } : answer,
      ),
      eventTime: "15:00",
      map,
    });

    expect(quote.lines.map((line) => line.productId)).toEqual([
      "unforgettable",
    ]);
  });

  test("given: a package no rule names, should: report the answer as unmatched", () => {
    const quote = quoteBooking({
      answers: [{ ...answers[0], answer: "Custom package" } as BookingAnswer],
      eventTime: "",
      map,
    });

    expect(quote.lines).toEqual([]);
    expect(quote.unmatched).toEqual([
      {
        answer: "Custom package",
        question: "Which package would you like to book?",
      },
    ]);
  });

  test("given: a price written with or without commas, should: match either way", () => {
    const quote = quoteBooking({
      answers,
      eventTime: "",
      map: {
        cautionMinor: null,
        rules: [
          { itemId: "pkg", kind: "answer", productId: "p", text: "₦350000" },
        ],
      },
    });

    expect(quote.lines).toHaveLength(1);
  });
});

describe("countInAnswer()", () => {
  test.each([
    ["2", 2],
    ["2 extra mascots", 2],
    ["1,000 gift boxes", 1000],
    ["None", 0],
    ["", 0],
    ["999999", 1000],
  ])("given: %j, should: read %i", (answer, expected) => {
    expect(countInAnswer(answer)).toEqual(expected);
  });
});

describe("parseQuoteMap()", () => {
  test("given: stored rules with one broken, should: keep the valid ones", () => {
    expect(
      parseQuoteMap({
        cautionMinor: 5_000_000,
        rules: [
          { itemId: "pkg", kind: "answer", productId: "p", text: "VIP" },
          { kind: "after", productId: "p", time: "25:00" },
          "nonsense",
        ],
      }),
    ).toEqual({
      cautionMinor: 5_000_000,
      rules: [{ itemId: "pkg", kind: "answer", productId: "p", text: "VIP" }],
    });
  });

  test("given: nothing stored, should: give an empty map", () => {
    expect(parseQuoteMap({})).toEqual({ cautionMinor: null, rules: [] });
    expect(parseQuoteMap(null)).toEqual({ cautionMinor: null, rules: [] });
  });
});
