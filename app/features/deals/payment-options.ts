import { z } from "zod";

import type { PaymentOption } from "~/generated/browser";

z.config({ jitless: true });

/** Every way a customer can pay, in the order the app shows them. */
export const PAYMENT_OPTIONS = [
  "bankTransfer",
  "paystack",
  "stripe",
] as const satisfies readonly PaymentOption[];

/** The options that send the customer to a payment provider. */
export const ONLINE_PAYMENT_OPTIONS = ["paystack", "stripe"] as const;

/** How a workflow (and each deal on it) takes payment. */
export type PaymentSettings = {
  paymentOptions: PaymentOption[];
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
};

export type PaymentSettingsIssue = "noPaymentOption" | "bankDetailsIncomplete";

/** Whether customers can be told where to transfer to. */
export function hasBankDetails(
  settings: Omit<PaymentSettings, "paymentOptions">,
) {
  return Boolean(
    settings.bankName && settings.bankAccountNumber && settings.bankAccountName,
  );
}

/**
 * Problems that stop payment settings being saved: no way to pay at all, or a
 * bank account with some of its details missing. Bank transfer with no account
 * yet is allowed; the customer is told to ask the business.
 */
export function validatePaymentSettings(
  settings: PaymentSettings,
): PaymentSettingsIssue[] {
  const issues: PaymentSettingsIssue[] = [];
  if (settings.paymentOptions.length === 0) issues.push("noPaymentOption");
  const filled = [
    settings.bankName,
    settings.bankAccountNumber,
    settings.bankAccountName,
  ].filter(Boolean).length;
  if (filled > 0 && filled < 3) issues.push("bankDetailsIncomplete");
  return issues;
}

/** Payment settings as the workflow editor sends them, tidied up. */
export const paymentSettingsSchema = z.object({
  bankAccountName: z.string().trim().max(120),
  bankAccountNumber: z
    .string()
    .trim()
    .max(40)
    .regex(/^[0-9A-Za-z -]*$/),
  bankName: z.string().trim().max(100),
  paymentOptions: z
    .array(z.enum(PAYMENT_OPTIONS))
    .max(PAYMENT_OPTIONS.length)
    // Kept in the app's order, without repeats.
    .transform((options) =>
      PAYMENT_OPTIONS.filter((option) => options.includes(option)),
    ),
});
