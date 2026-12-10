import { describe, expect, test } from "vitest";

import { eventDateTime, formatEventAt } from "./event-time";

describe("eventDateTime()", () => {
  test("given: a Lagos date and time, should: give the moment in UTC (Lagos is UTC+1)", () => {
    expect(eventDateTime("2027-01-16", "19:30")).toEqual(
      new Date("2027-01-16T18:30:00.000Z"),
    );
  });

  test("given: no time, should: use noon", () => {
    expect(eventDateTime("2027-01-16")).toEqual(
      new Date("2027-01-16T11:00:00.000Z"),
    );
  });

  test("given: another zone with daylight saving, should: use its offset that day", () => {
    expect(eventDateTime("2027-07-01", "09:00", "Europe/London")).toEqual(
      new Date("2027-07-01T08:00:00.000Z"),
    );
  });

  test.each([
    ["7:30 PM", "2027-01-16T18:30:00.000Z"],
    ["7pm", "2027-01-16T18:00:00.000Z"],
    ["12:15 am", "2027-01-15T23:15:00.000Z"],
    ["19:30:00", "2027-01-16T18:30:00.000Z"],
  ])("given: the time %j, should: read it as %s", (time, expected) => {
    expect(eventDateTime("2027-01-16", time)).toEqual(new Date(expected));
  });

  test.each([
    ["not a date"],
    ["2027-13-40"],
  ])("given: %j, should: return null", (date) => {
    expect(eventDateTime(date, "10:00")).toBeNull();
  });

  test.each([
    ["13pm"],
    ["25:00"],
    ["evening"],
    ["7"],
  ])("given: the time %j, should: keep the date and use noon", (time) => {
    expect(eventDateTime("2027-01-16", time)).toEqual(
      new Date("2027-01-16T11:00:00.000Z"),
    );
  });
});

describe("formatEventAt()", () => {
  test("given: a moment, should: show it in Lagos time", () => {
    expect(formatEventAt(new Date("2027-01-16T18:30:00.000Z"), "en-GB")).toBe(
      "16 Jan 2027, 19:30",
    );
  });
});
