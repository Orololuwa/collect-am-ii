import { describe, expect, test } from "vitest";

import { getTemplateById } from "../templates";
import { generateExportHTML } from "./html-generator.server";
import {
  fillSectionGaps,
  lastSectionLook,
  sectionBackground,
} from "./section-gaps";

const page = (body: string) =>
  `<html><head><style></style></head><body><div class="template-container">${body}</div></body></html>`;

describe("fillSectionGaps()", () => {
  test("given: a coloured section above another, should: fill the space between them with its colour", () => {
    const html = fillSectionGaps(
      page(
        '<section class="section-oc-header" style="background-color: #111827; padding: 2rem;">A</section>' +
          '<section class="section-oc-items" style="padding: 1rem;">B</section>',
      ),
    );

    expect(html).toContain(
      '</section><div class="section-gap" aria-hidden="true" style="height: 2rem; background: #111827;"></div><section',
    );
    expect(html).toContain(
      'section[class^="section-"] { margin-top: 0; margin-bottom: 0; }',
    );
  });

  test("given: a full-width last section, should: run it on to the bottom of the page", () => {
    const html = fillSectionGaps(
      page(
        '<section class="section-oc-header" style="padding: 2rem;">A</section>' +
          '<section class="section-oc-footer" style="background-color: #eeeeee;">B</section>',
      ),
    );

    expect(html).toContain(
      '<section data-last-section class="section-oc-footer"',
    );
    // Nothing after the last section.
    expect(html.match(/section-gap"/g)).toHaveLength(1);
  });

  test("given: an inset last block and a hidden section, should: keep the block's size and leave no hole for the hidden one", () => {
    const html = fillSectionGaps(
      page(
        '<section class="section-oc-header" style="padding: 2rem;">A</section>' +
          '<section class="section-oc-items" style="visibility: hidden;">B</section>' +
          '<section class="section-oc-footer" style="background-color: #eeeeee; margin: 0 2rem 2rem;">C</section>',
      ),
    );

    expect(html).not.toContain("data-last-section ");
    expect(html.match(/section-gap"/g)).toHaveLength(1);
    expect(html).toContain('[style*="visibility: hidden"] { display: none; }');
  });

  test("given: a page the generators didn't make, should: leave it alone", () => {
    expect(fillSectionGaps("<p>hi</p>")).toEqual("<p>hi</p>");
  });

  test("given: the professional order confirmation, should: carry its header colour into the gap below it", () => {
    const template = getTemplateById("order-confirmation-professional");
    if (!template) throw new Error("no template");
    const [header] = [...template.sections].sort((a, b) => a.order - b.order);
    if (!header) throw new Error("no header");
    const colour = sectionBackground(header, template.colorPalette);
    expect(colour).not.toEqual("");

    const html = generateExportHTML(
      template.sections,
      template.globalStyles,
      "order-confirmation",
      template.colorPalette,
    );

    expect(html).toContain(
      `<div class="section-gap" aria-hidden="true" style="height: 2rem; background: ${colour};"></div>`,
    );
  });
});

describe("lastSectionLook()", () => {
  test("given: a document, should: read the last visible section's colours when it runs full width", () => {
    const section = (style: string) =>
      `<section class="section-oc-footer" style="${style}">x</section>`;

    expect(
      lastSectionLook(
        page(
          section("background-color: #111827; color: #ffffff; padding: 2rem;") +
            section("visibility: hidden; background-color: #ff0000;"),
        ),
      ),
    ).toEqual({ background: "#111827", color: "#ffffff" });
    // Also once its gaps are filled.
    expect(
      lastSectionLook(
        fillSectionGaps(page(section("background-color: #111827;"))),
      ),
    ).toEqual({ background: "#111827", color: "" });
    expect(lastSectionLook(page(section("padding: 2rem;")))).toBeNull();
    expect(
      lastSectionLook(
        page(section("background-color: #111827; margin: 0 2rem;")),
      ),
    ).toBeNull();
  });
});
