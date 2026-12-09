/** Nigeria, where most CollectAm businesses are. */
export const DEFAULT_PHONE_COUNTRY_CODE = "234";

/**
 * A phone number as `+<country code><number>`, so "0812 874 3495",
 * "+234 812 874 3495" and "2348128743495" all match. Numbers without a
 * country code are taken to be local to `defaultCountryCode`. Null when it
 * doesn't look like a phone number.
 *
 * The booking intake migration backfills existing customers with the same
 * rules in SQL; keep the two in step.
 */
export function normalizePhone(
  raw: string,
  defaultCountryCode: string = DEFAULT_PHONE_COUNTRY_CODE,
): string | null {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) {
    return null;
  }

  let international: string;
  if (trimmed.startsWith("+")) {
    international = digits;
  } else if (digits.startsWith("00")) {
    international = digits.slice(2);
  } else if (digits.startsWith("0")) {
    international = defaultCountryCode + digits.slice(1);
  } else if (digits.startsWith(defaultCountryCode) && digits.length > 10) {
    international = digits;
  } else if (digits.length === 10) {
    international = defaultCountryCode + digits;
  } else {
    international = digits;
  }

  return international.length >= 8 && international.length <= 15
    ? `+${international}`
    : null;
}
