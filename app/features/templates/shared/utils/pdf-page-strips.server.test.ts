import { describe, expect, test } from "vitest";

import { cssColourToHex, pageCss, pageRuns } from "./pdf-page-strips.server";

describe("cssColourToHex()", () => {
  test.each([
    ["rgb(17, 24, 39)", "#111827"],
    ["rgba(17, 24, 39, 1)", "#111827"],
    ["rgb(10 0 0)", "#0a0000"],
    ["rgba(0, 0, 0, 0)", null],
    ["#FFF", "#ffffff"],
    ["", null],
  ])("given: %j, should: give %j", (value, expected) => {
    expect(cssColourToHex(value)).toEqual(expected);
  });
});

describe("pageCss()", () => {
  test("given: a dark colour and a page-number strip, should: fill the strip and the page behind with it, and print the page number in white", () => {
    const css = pageCss("#111827", true);
    expect(css).toContain("html { background: #111827;");
    expect(css).toContain('@bottom-left { content: ""; background: #111827;');
    expect(css).toContain('@bottom-right { content: ""; background: #111827;');
    expect(css).toMatch(
      /@bottom-center \{ background: #111827;[^}]*color: #ffffff; \}/,
    );
  });

  test("given: a light colour, should: keep the usual grey page number", () => {
    expect(pageCss("#fce4ec", true)).toContain("color: #777777;");
  });

  test("given: no page-number strip, should: colour only the page behind", () => {
    const css = pageCss("#111827", false);
    expect(css).toContain("html { background: #111827;");
    expect(css).not.toContain("@page");
  });

  test("given: white or nothing, should: leave the page white, with sections that have no colour of their own on white paper", () => {
    for (const colour of ["#ffffff", null]) {
      const css = pageCss(colour, true);
      expect(css).toContain("html { background: #ffffff;");
      expect(css).not.toContain("@page");
      expect(css).toContain(
        '.lh-document > :not([style*="background"]) { background: #ffffff; }',
      );
    }
  });
});

describe("pageRuns()", () => {
  test("given: each page's CSS, should: group consecutive pages that share it", () => {
    expect(pageRuns(["a", "a", "", "b", "b", "b"])).toEqual([
      { css: "a", range: "1-2" },
      { css: "", range: "3" },
      { css: "b", range: "4-6" },
    ]);
    expect(pageRuns(["", ""])).toEqual([{ css: "", range: "1-2" }]);
  });
});
