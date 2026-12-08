import { useTranslation } from "react-i18next";

/** Formats an amount in major units: "₦1,700,000.00". */
export function useMoney(currency: string) {
  const { i18n } = useTranslation();
  return (amount: string) => {
    try {
      return new Intl.NumberFormat(i18n.language, {
        currency,
        // "₦1,700,000.00" rather than "NGN 1,700,000.00".
        currencyDisplay: "narrowSymbol",
        style: "currency",
      }).format(Number(amount));
    } catch {
      return `${currency} ${amount}`;
    }
  };
}

/** Formats a YYYY-MM-DD date in the member's language. */
export function useDateOnly() {
  const { i18n } = useTranslation();
  return (date: string) =>
    new Intl.DateTimeFormat(i18n.language, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(`${date}T12:00:00Z`));
}
