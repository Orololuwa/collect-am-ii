import { describe, expect, test } from "vitest";

import { readableAccent } from "./terms-pdf.server";

describe("readableAccent()", () => {
  test("given: a palette starting with light colours, should: pick the first one readable on white", () => {
    expect(
      readableAccent(["#e0e7ff", "#f8fafc", "#1e3a8a"], "#18181b"),
    ).toEqual("#1e3a8a");
  });

  test("given: only light or invalid colours, should: fall back", () => {
    expect(readableAccent(["#fff", "red", "#fde68a"], "#18181b")).toEqual(
      "#18181b",
    );
  });
});
