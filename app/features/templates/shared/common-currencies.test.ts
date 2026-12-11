import { describe, expect, test } from "vitest";

import {
  DEFAULT_CURRENCY,
  getCommonCurrencyLabel,
  getCurrencyFromTemplateForCheckout,
  SUPPORTED_CURRENCIES,
  SUPPORTED_CURRENCY_CODES,
  supportedCurrencyOr,
} from "./common-currencies";

describe("supported currencies", () => {
  test("given: the pickers, should: offer naira only, as the default", () => {
    expect(DEFAULT_CURRENCY).toEqual("NGN");
    expect(SUPPORTED_CURRENCIES).toEqual([
      { code: "NGN", name: "Nigerian Naira (₦)" },
    ]);
    expect(SUPPORTED_CURRENCY_CODES).toEqual(["NGN"]);
  });

  test("given: a currency businesses can't choose, should: fall back to naira", () => {
    expect(supportedCurrencyOr("ngn")).toEqual("NGN");
    expect(supportedCurrencyOr("USD")).toEqual("NGN");
    expect(supportedCurrencyOr(null)).toEqual("NGN");
    expect(
      getCurrencyFromTemplateForCheckout({ globalStyles: { currency: "USD" } }),
    ).toEqual("NGN");
  });

  test("given: a record saved in another currency, should: still name it", () => {
    expect(getCommonCurrencyLabel("usd")).toEqual("US Dollar ($)");
  });
});
