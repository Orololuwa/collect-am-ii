import { describe, expect, test } from "vitest";

import type { LetterheadSnapshot } from "./letterhead";
import {
  brandPalette,
  DEFAULT_LETTERHEAD,
  followTemplateColors,
  footerSurface,
  guessPaletteRoles,
  headerStyleFor,
  opensWithColourBlock,
  parseLetterheadSnapshot,
  resolveLetterhead,
  startFromLetterhead,
  textSlotsOf,
} from "./letterhead";
import { stampHtml, wrapWithLetterhead } from "./letterhead-render.server";
import {
  getTemplateById,
  predefinedTemplates,
} from "~/features/templates/shared/templates";
import { generateExportHTML } from "~/features/templates/shared/utils/html-generator.server";

const letterhead = resolveLetterhead(
  {
    ...DEFAULT_LETTERHEAD,
    accentColor: "#f8bbd0",
    footerText: "Thank you for choosing us",
    headingFont: "Poppins",
    mainColor: "#c2185b",
    phone: "0812 874 3495",
    tagline: "Surprises · Smiles · Unforgettable Moments",
  },
  {
    billingEmail: "hello@mascotmoments.ng",
    imageUrl: "",
    name: "Mascot 'N' Momentz",
  },
);

describe("guessPaletteRoles()", () => {
  test.each([
    [
      ["#ffffff", "#000000"],
      ["page", "text"],
    ],
    [
      ["#eff6ff", "#0F2854", "#4988C4", "#ffffff"],
      ["tint", "main", "accent", "page"],
    ],
    [
      ["#1e3a5f", "#ffffff", "#3b82f6", "#f8fafc"],
      ["main", "page", "accent", "tint"],
    ],
  ])("given: the palette %j, should: read the roles %j", (palette, roles) => {
    expect(guessPaletteRoles(palette)).toEqual(roles);
  });

  test("given: a professional palette and a light accent, should: repaint it in the letterhead's colours, keeping the main colour behind white text", () => {
    expect(
      brandPalette(["#eff6ff", "#0F2854", "#4988C4", "#ffffff"], letterhead),
    ).toEqual([letterhead.highlight, "#c2185b", "#c2185b", "#ffffff"]);
  });

  test("given: a strong accent, should: use it where the template has its accent", () => {
    expect(
      brandPalette(["#eff6ff", "#0F2854", "#4988C4", "#ffffff"], {
        ...letterhead,
        accentColor: "#00695c",
      })[2],
    ).toEqual("#00695c");
  });

  test("given: no accent of its own, should: follow the main colour", () => {
    expect(
      resolveLetterhead(
        { ...DEFAULT_LETTERHEAD, mainColor: "#c2185b" },
        { billingEmail: "", imageUrl: "", name: "Acme" },
      ).accentColor,
    ).toEqual("#c2185b");
  });
});

describe("headerStyleFor()", () => {
  test("given: no choice of its own, should: follow its built-in template, else the letterhead", () => {
    const style = (
      headerStyle: "classic" | "band" | "centred" | null,
      sourceTemplateId: string | null,
    ) =>
      headerStyleFor({
        headerStyle,
        letterheadDefault: "centred",
        sourceTemplateId,
      });
    expect(style(null, "invoice-professional")).toEqual("band");
    expect(style(null, "quote-simple")).toEqual("classic");
    expect(style(null, "receipt-elegant")).toEqual("centred");
    expect(style(null, null)).toEqual("centred");
    expect(style("classic", "invoice-professional")).toEqual("classic");
  });
});

describe("parseLetterheadSnapshot()", () => {
  test("given: a stored snapshot and junk, should: read only the snapshot", () => {
    const snapshot: LetterheadSnapshot = { headerStyle: "band", letterhead };
    expect(
      parseLetterheadSnapshot(JSON.parse(JSON.stringify(snapshot))),
    ).toEqual(snapshot);
    expect(parseLetterheadSnapshot(null)).toBeNull();
    expect(parseLetterheadSnapshot({ headerStyle: "band" })).toBeNull();
  });
});

describe("wrapWithLetterhead()", () => {
  const template = getTemplateById("invoice-professional");
  if (!template) throw new Error("no built-in invoice");
  const html = generateExportHTML(
    template.sections,
    template.globalStyles,
    "invoice",
    template.colorPalette,
  );

  test("given: an invoice and a band letterhead, should: put the band first, hide the template's company block, and number pages in the margin", () => {
    const wrapped = wrapWithLetterhead(
      html,
      { headerStyle: "band", letterhead },
      { mode: "export", templateType: "invoice" },
    );

    const container = wrapped.indexOf('<div class="template-container">');
    expect(wrapped.indexOf('data-letterhead="band"')).toBeGreaterThan(
      container,
    );
    expect(wrapped.indexOf('data-letterhead="band"')).toBeLessThan(
      wrapped.indexOf('class="lh-document"'),
    );
    expect(wrapped).toContain(
      ".invoice-company-info { display: none !important; }",
    );
    expect(wrapped).toContain('counter(page) " of " counter(pages)');
    expect(wrapped).toContain("Thank you for choosing us");
    // The band moves contact details to the footer.
    expect(wrapped).toContain("0812 874 3495");
    expect(wrapped).toContain("family=Poppins");
  });

  test("given: a receipt stamp, should: draw the business name stamped paid with the date", () => {
    const stamp = stampHtml(letterhead, {
      date: new Date("2026-12-10T10:00:00.000Z"),
      label: "PAID",
    });

    expect(stamp).toContain("PAID");
    expect(stamp).toContain("Mascot &#039;N&#039; Momentz");
    expect(stamp).toContain("10 DEC 2026");
    expect(stamp).toContain("#c2185b");
  });

  test("given: a page the generators didn't make, should: leave it alone", () => {
    expect(
      wrapWithLetterhead(
        "<html><body><p>hi</p></body></html>",
        { headerStyle: "classic", letterhead },
        { mode: "preview", templateType: "invoice" },
      ),
    ).toEqual("<html><body><p>hi</p></body></html>");
  });
});

describe("templates started from the letterhead", () => {
  test("given: a professional template, should: start in the letterhead's colours and body font", () => {
    const started = startFromLetterhead(
      {
        colorPalette: ["#eff6ff", "#0F2854", "#4988C4", "#ffffff"],
        globalStyles: { color: "$colorPalette[1]", fontFamily: "Inter" },
      },
      letterhead,
    );

    expect(started.colorPalette).toEqual([
      letterhead.highlight,
      letterhead.textColor,
      "#c2185b",
      "#ffffff",
    ]);
    expect(started.globalStyles.fontFamily).toMatch(/^"Inter"/);
  });

  test("given: its colours changed in the editor, should: recolour its letterhead to match", () => {
    const recoloured = followTemplateColors(
      letterhead,
      ["#e0f2f1", "#111827", "#00695c", "#ffffff"],
      { color: "$colorPalette[1]" },
    );

    expect(recoloured.mainColor).toEqual("#00695c");
    expect(recoloured.textColor).toEqual("#111827");
    expect(recoloured.onMain).toEqual("#ffffff");
    // Everything else stays as copied.
    expect(recoloured.name).toEqual(letterhead.name);
  });

  test("given: a black-and-white template, should: keep the letterhead's own brand colour", () => {
    expect(
      followTemplateColors(letterhead, ["#ffffff", "#111827"], {
        color: "$colorPalette[1]",
      }).mainColor,
    ).toEqual("#c2185b");
  });
});

describe("opensWithColourBlock()", () => {
  test.each([
    ["quote-professional", true],
    ["invoice-professional", true],
    ["quote-simple", false],
    ["receipt-simple", false],
    ["invoice-elegant", false],
  ])("given: the %s template, should: say %s", (id, expected) => {
    const template = getTemplateById(id);
    if (!template) throw new Error(`no ${id}`);
    expect(
      opensWithColourBlock(template.sections, template.colorPalette),
    ).toEqual(expected);
  });

  test("given: its coloured header hidden, should: look at the next section", () => {
    const template = getTemplateById("quote-professional");
    if (!template) throw new Error("no template");
    const sections = template.sections.map((section) =>
      section.order === 0
        ? {
            ...section,
            styles: { ...section.styles, visibility: "hidden" as const },
          }
        : section,
    );
    expect(opensWithColourBlock(sections, template.colorPalette)).toEqual(
      false,
    );
  });
});

describe("built-in templates", () => {
  test("given: each document type with Simple and Professional templates, should: list Professional first, then Simple, then an Elegant one with the same sections", () => {
    const types = Object.entries(predefinedTemplates).filter(
      ([type, starters]) =>
        starters.some((starter) => starter.id === `${type}-simple`),
    );
    expect(types.length).toBeGreaterThanOrEqual(10);
    for (const [type, starters] of types) {
      expect(starters.map((s) => s.id)).toEqual([
        `${type}-professional`,
        `${type}-simple`,
        `${type}-elegant`,
      ]);
      const professional = starters.find((s) => s.id.endsWith("-professional"));
      const elegant = starters.find((s) => s.id === `${type}-elegant`);
      expect(elegant?.name).toMatch(/^Elegant /);
      expect(elegant?.sections.map((s) => s.type)).toEqual(
        professional?.sections.map((s) => s.type),
      );
    }
  });

  test("given: a letterhead with a pale accent, should: take its colours by role, with the main colour for lines", () => {
    const template = getTemplateById("invoice-elegant");
    if (!template) throw new Error("no template");
    const started = startFromLetterhead(template, letterhead);
    expect(started.colorPalette).toEqual([
      "#ffffff",
      letterhead.textColor,
      letterhead.mainColor,
      letterhead.highlight,
    ]);
  });
});

describe("snug letterheads", () => {
  const template = getTemplateById("quote-professional");
  if (!template) throw new Error("no template");
  const html = generateExportHTML(
    template.sections,
    template.globalStyles,
    "quote",
    template.colorPalette,
  );
  const wrap = (snug: boolean) =>
    wrapWithLetterhead(
      html,
      { headerStyle: "classic", letterhead },
      { mode: "preview", snug, templateType: "quote" },
    );

  test("given: a classic letterhead above a coloured block, should: sit closer and leave out its line", () => {
    expect(wrap(true)).toContain("padding:16px 32px 14px");
    expect(wrap(true)).not.toContain("height:3px");
    expect(wrap(false)).toContain("padding:24px 32px 0");
    expect(wrap(false)).toContain("height:3px");
  });
});

describe("footerSurface()", () => {
  test.each([
    ["#111827", "#ffffff", { background: "#111827", color: "#ffffff" }],
    // Text that wouldn't read on it gives way to white or near-black.
    ["#111827", "#1f2937", { background: "#111827", color: "#ffffff" }],
    ["#fce4ec", "", { background: "#fce4ec", color: "#111111" }],
    ["#ffffff", "#000000", null],
    ["transparent", "", null],
  ])("given: a %s section with %j text, should: give %j", (background, color, expected) => {
    expect(footerSurface(background, color)).toEqual(expected);
  });
});

describe("the footer under a coloured last section", () => {
  const page = (footerStyle: string) =>
    `<html lang="en"><head></head><body><div class="template-container"><section class="section-invoice-header" style="padding: 2rem;">A</section><section class="section-invoice-footer" style="${footerStyle}">B</section></div></body></html>`;
  const coloured = { ...letterhead, footerText: "Thanks!", pageNumbers: true };

  test("given: a full-width coloured last section, should: carry its colours into the footer, and mark the PDF's page strips", () => {
    const wrapped = wrapWithLetterhead(
      page("background-color: #111827; color: #ffffff;"),
      { headerStyle: "classic", letterhead: coloured },
      { mode: "export", templateType: "invoice" },
    );

    expect(wrapped).toMatch(
      /<footer data-letterhead="footer" style="background:#111827/,
    );
    expect(wrapped).toContain('<html lang="en" data-page-strip>');
  });

  test("given: a white or inset last section, should: keep the usual footer", () => {
    for (const style of [
      "background-color: #ffffff;",
      "background-color: #111827; margin: 0 2rem 2rem;",
    ]) {
      const wrapped = wrapWithLetterhead(
        page(style),
        { headerStyle: "classic", letterhead: coloured },
        { mode: "export", templateType: "invoice" },
      );
      expect(wrapped).toMatch(
        /<footer data-letterhead="footer" style="padding:0 32px"/,
      );
    }
  });
});

describe("Professional templates with a letterhead", () => {
  const slotOf = (value: unknown) =>
    Number(/^\$colorPalette\[(\d+)\]$/.exec(String(value ?? ""))?.[1] ?? -1);
  const professional = Object.values(predefinedTemplates)
    .flat()
    .filter((template) => /^[a-z-]+-professional$/.test(template.id))
    .filter((template) => template.type !== "resume");

  test.each(
    professional.map((template) => [template.id, template] as const),
  )("given: %s, should: paint its header in the letterhead's brand colour and its body text in the text colour", (_, template) => {
    const palette = brandPalette(
      template.colorPalette,
      letterhead,
      textSlotsOf(template.globalStyles),
    );
    const [header] = [...template.sections].sort((a, b) => a.order - b.order);
    const headerFill = palette[slotOf(header?.styles.backgroundColor)];
    const bodyText =
      palette[
        slotOf(template.globalStyles.color ?? template.globalStyles.textColor)
      ];

    expect([letterhead.mainColor, letterhead.accentColor]).toContain(
      headerFill,
    );
    expect(bodyText).toEqual(letterhead.textColor);
  });
});
