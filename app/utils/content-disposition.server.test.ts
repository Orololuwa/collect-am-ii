import { describe, expect, test } from "vitest";

import { contentDisposition } from "./content-disposition.server";

describe("contentDisposition()", () => {
  test("given: a name with an em dash and naira sign, should: give an ASCII fallback and the encoded name", () => {
    const header = contentDisposition(
      "attachment",
      "Mascot Moments — Terms ₦50,000.pdf",
    );

    expect(header).toEqual(
      `attachment; filename="Mascot Moments - Terms _50,000.pdf"; filename*=UTF-8''Mascot%20Moments%20%E2%80%94%20Terms%20%E2%82%A650%2C000.pdf`,
    );
    // Headers must be bytes 0-255, or the server throws.
    expect([...header].every((char) => char.charCodeAt(0) <= 255)).toEqual(
      true,
    );
  });

  test("given: quotes and line breaks, should: strip them", () => {
    expect(contentDisposition("inline", 'a"b\r\nc.pdf')).toEqual(
      `inline; filename="abc.pdf"; filename*=UTF-8''abc.pdf`,
    );
  });
});
