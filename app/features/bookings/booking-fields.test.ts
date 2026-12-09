import { describe, expect, test } from "vitest";

import {
  answerText,
  extractBookingDetails,
  guessFieldMap,
  parseFieldMap,
} from "./booking-fields";

const questions = (titles: string[]) =>
  titles.map((question, index) => ({ itemId: `item-${index}`, question }));

describe("guessFieldMap()", () => {
  test("given: the surprise booking form's questions, should: find each detail", () => {
    const form = questions([
      "Which package would you like to book?",
      "Customer full name",
      "Phone / WhatsApp",
      "Email (optional)",
      "Celebrant's name",
      "Relationship to celebrant",
      "Occasion",
      "Event date",
      "Preferred time",
      "Venue / full address",
      "Google Maps pin / location link",
      "On-site contact person and phone",
      "Customer full name (signature)",
      "Date",
    ]);

    expect(guessFieldMap(form)).toEqual({
      customerName: "item-1",
      email: "item-3",
      eventDate: "item-7",
      eventTime: "item-8",
      package: "item-0",
      phone: "item-2",
      venue: "item-9",
    });
  });

  test("given: the corporate form's questions, should: skip the company name and address", () => {
    const form = questions([
      "Company / Organisation name",
      "Company address",
      "Contact person",
      "Job title / Department",
      "Phone number",
      "Email address",
      "Type of celebration",
      "Proposed event date",
      "Event time",
      "Event venue",
      "Preferred mascot appearance time",
      "Company representative (full name)",
      "Date",
    ]);

    expect(guessFieldMap(form)).toEqual({
      customerName: "item-2",
      email: "item-5",
      eventDate: "item-7",
      eventTime: "item-8",
      phone: "item-4",
      venue: "item-9",
    });
  });

  test("given: no matching questions, should: return an empty map", () => {
    expect(guessFieldMap(questions(["Favourite colour"]))).toEqual({});
  });
});

describe("answerText()", () => {
  test.each([
    ["  Panda ", "Panda"],
    [["Red", "Gold"], "Red, Gold"],
    [[["A", "B"], ["C"]], "A, B; C"],
    [42, "42"],
    [null, ""],
  ])("given: %j, should: return %j", (answer, expected) => {
    expect(answerText(answer)).toEqual(expected);
  });
});

describe("extractBookingDetails()", () => {
  test("given: answers and a map, should: pick the mapped answers and leave the rest empty", () => {
    const answers = [
      { answer: "Tolu Adeyemi", itemId: "a", question: "Customer full name" },
      { answer: "08128743495", itemId: "b", question: "Phone / WhatsApp" },
    ];

    expect(
      extractBookingDetails(answers, {
        customerName: "a",
        phone: "b",
        venue: "gone",
      }),
    ).toEqual({
      customerName: "Tolu Adeyemi",
      email: "",
      eventDate: "",
      eventTime: "",
      package: "",
      phone: "08128743495",
      venue: "",
    });
  });
});

describe("parseFieldMap()", () => {
  test("given: stored JSON with unknown keys and bad values, should: keep only valid entries", () => {
    expect(
      parseFieldMap({ customerName: "a", other: "b", phone: 3, venue: "" }),
    ).toEqual({ customerName: "a" });
  });

  test("given: something that isn't an object, should: return an empty map", () => {
    expect(parseFieldMap("nope")).toEqual({});
  });
});
