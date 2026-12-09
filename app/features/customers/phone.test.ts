import { describe, expect, test } from "vitest";

import { normalizePhone } from "./phone";

describe("normalizePhone()", () => {
  test.each([
    ["0812 874 3495", "+2348128743495"],
    ["08128743495", "+2348128743495"],
    ["+234 812 874 3495", "+2348128743495"],
    ["2348128743495", "+2348128743495"],
    ["8128743495", "+2348128743495"],
    ["00234 812 874 3495", "+2348128743495"],
    ["+44 20 7946 0958", "+442079460958"],
    ["(0)812-874-3495", "+2348128743495"],
  ])("given: %s, should: return %s", (raw, expected) => {
    expect(normalizePhone(raw)).toEqual(expected);
  });

  test.each([
    [""],
    ["n/a"],
    ["12345"],
    ["+1234567890123456789"],
  ])("given: %j, should: return null", (raw) => {
    expect(normalizePhone(raw)).toBeNull();
  });

  test("given: another default country, should: use it for local numbers", () => {
    expect(normalizePhone("020 7946 0958", "44")).toEqual("+442079460958");
  });
});
