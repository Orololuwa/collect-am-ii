import { describe, expect, test } from "vitest";

import { canonicalJson, hashPayload } from "./pending-actions.server";

describe("pending action payload hashes", () => {
  test("given: the same payload with keys in another order, should: hash the same", () => {
    const a = {
      deal: { currency: "NGN", items: [{ name: "Hall", quantity: 2 }] },
    };
    const b = {
      deal: { items: [{ quantity: 2, name: "Hall" }], currency: "NGN" },
    };

    expect(canonicalJson(a)).toEqual(canonicalJson(b));
    expect(hashPayload(a)).toEqual(hashPayload(b));
  });

  test("given: any change to a value or the line order, should: hash differently", () => {
    const base = { items: [{ quantity: 2 }, { quantity: 3 }] };

    expect(hashPayload(base)).not.toEqual(
      hashPayload({ items: [{ quantity: 2 }, { quantity: 4 }] }),
    );
    expect(hashPayload(base)).not.toEqual(
      hashPayload({ items: [{ quantity: 3 }, { quantity: 2 }] }),
    );
  });

  test("given: undefined fields, should: leave them out like stored JSON does", () => {
    expect(canonicalJson({ a: 1, b: undefined })).toEqual(
      canonicalJson({ a: 1 }),
    );
  });
});
