import { describe, expect, test } from "vitest";

import {
  colorWarnings,
  contrastRatio,
  DEFAULT_LETTERHEAD,
  fontStack,
  googleFontsUrl,
  instagramHandle,
  normalizeHex,
  resolveLetterhead,
  textOn,
  tint,
} from "./letterhead";
import { dominantColors } from "./logo-colors";

const organization = {
  billingEmail: "hello@mascotmoments.ng",
  imageUrl: "https://res.cloudinary.com/demo/logo.png",
  name: "Mascot 'N' Momentz",
};

describe("normalizeHex()", () => {
  test.each([
    ["#C2185B", "#c2185b"],
    ["c2185b", "#c2185b"],
    ["#abc", "#aabbcc"],
    [" #FFF ", "#ffffff"],
    ["pink", null],
    ["#12345", null],
  ])("given: %j, should: give %j", (value, expected) => {
    expect(normalizeHex(value)).toEqual(expected);
  });
});

describe("colour contrast", () => {
  test("given: black and white, should: be 21:1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
  });

  test("given: a dark and a light main colour, should: put white text on the dark one and near-black on the light one", () => {
    expect(textOn("#c2185b")).toEqual("#ffffff");
    expect(textOn("#f8bbd0")).toEqual("#111111");
  });

  test("given: a tint, should: mix toward white", () => {
    expect(tint("#000000", 0.5)).toEqual("#808080");
    expect(tint("#c2185b", 0)).toEqual("#c2185b");
    expect(tint("#c2185b", 1)).toEqual("#ffffff");
  });

  test("given: a pale main colour and light text, should: warn about both", () => {
    expect(
      colorWarnings({
        accentColor: "#6b7280",
        mainColor: "#fde4ec",
        textColor: "#bbbbbb",
      }),
    ).toEqual(["mainOnWhite", "textOnWhite"]);
    expect(
      colorWarnings({
        accentColor: "#6b7280",
        mainColor: "#c2185b",
        textColor: "#111827",
      }),
    ).toEqual([]);
  });
});

describe("resolveLetterhead()", () => {
  test("given: no saved letterhead, should: use the organization's logo, name and billing email", () => {
    const letterhead = resolveLetterhead(null, organization);

    expect(letterhead).toMatchObject({
      contact: [{ kind: "email", value: "hello@mascotmoments.ng" }],
      headerStyle: "classic",
      logo: organization.imageUrl,
      name: "Mascot 'N' Momentz",
    });
  });

  test("given: its own details, should: use them, tidy links and keep empty ones off", () => {
    const letterhead = resolveLetterhead(
      {
        ...DEFAULT_LETTERHEAD,
        displayName: "Mascot Moments NG",
        instagram: "https://www.instagram.com/mascotmoments_ng/",
        logoUrl: "https://res.cloudinary.com/demo/wide.png",
        mainColor: "#c2185b",
        phone: "0812 874 3495",
        website: "https://mascotmoments.ng/",
      },
      organization,
    );

    expect(letterhead.name).toEqual("Mascot Moments NG");
    expect(letterhead.logo).toEqual("https://res.cloudinary.com/demo/wide.png");
    expect(letterhead.onMain).toEqual("#ffffff");
    expect(letterhead.contact).toEqual([
      { kind: "phone", value: "0812 874 3495" },
      { kind: "email", value: "hello@mascotmoments.ng" },
      { kind: "website", value: "mascotmoments.ng" },
      { kind: "instagram", value: "@mascotmoments_ng" },
    ]);
  });
});

describe("fonts", () => {
  test("given: a serif and an unknown font, should: give a serif stack and fall back to Inter", () => {
    expect(fontStack("Lora")).toContain("serif");
    expect(fontStack("Lora")).toMatch(/^"Lora"/);
    expect(fontStack("Comic Sans")).toMatch(/^"Inter"/);
  });

  test("given: the same font twice and an unknown one, should: load each listed font once", () => {
    expect(googleFontsUrl(["Poppins", "Poppins", "Comic Sans"])).toEqual(
      "https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap",
    );
  });
});

describe("instagramHandle()", () => {
  test.each([
    ["mascotmoments_ng", "@mascotmoments_ng"],
    ["@mascotmoments_ng", "@mascotmoments_ng"],
    ["instagram.com/mascotmoments_ng?igsh=x", "@mascotmoments_ng"],
    ["", ""],
  ])("given: %j, should: give %j", (value, expected) => {
    expect(instagramHandle(value)).toEqual(expected);
  });
});

describe("dominantColors()", () => {
  const pixel = (r: number, g: number, b: number, a = 255) => [r, g, b, a];

  test("given: a pink logo on white with black text, should: suggest the pink first and skip white, black and see-through pixels", () => {
    const pixels = new Uint8ClampedArray([
      ...Array.from({ length: 50 }, () => pixel(255, 255, 255)).flat(),
      ...Array.from({ length: 30 }, () => pixel(194, 24, 91)).flat(),
      ...Array.from({ length: 10 }, () => pixel(0, 0, 0)).flat(),
      ...Array.from({ length: 8 }, () => pixel(30, 136, 229)).flat(),
      ...Array.from({ length: 20 }, () => pixel(10, 200, 10, 0)).flat(),
    ]);

    expect(dominantColors(pixels)).toEqual(["#c2185b", "#1e88e5"]);
  });

  test("given: a grey logo, should: suggest nothing", () => {
    const pixels = new Uint8ClampedArray(
      Array.from({ length: 20 }, () => pixel(128, 128, 128)).flat(),
    );

    expect(dominantColors(pixels)).toEqual([]);
  });
});
