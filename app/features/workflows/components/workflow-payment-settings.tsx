import { LandmarkIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Checkbox } from "~/components/ui/checkbox";
import { Field, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import type {
  PaymentSettings,
  PaymentSettingsIssue,
} from "~/features/deals/payment-options";
import {
  hasBankDetails,
  PAYMENT_OPTIONS,
} from "~/features/deals/payment-options";
import type { PaymentOption } from "~/generated/browser";

/**
 * How customers pay deals on the workflow: which options the deal page offers,
 * and the account bank transfers go to.
 */
export function WorkflowPaymentSettings({
  value,
  onChange,
  issues,
  configuredProviders,
}: {
  value: PaymentSettings;
  onChange: (value: PaymentSettings) => void;
  issues: PaymentSettingsIssue[];
  /** Online providers this server has keys for. */
  configuredProviders: { paystack: boolean; stripe: boolean };
}) {
  const { t } = useTranslation("workflows", { keyPrefix: "payment" });
  const bankTransfer = value.paymentOptions.includes("bankTransfer");
  const toggle = (option: PaymentOption, checked: boolean) =>
    onChange({
      ...value,
      paymentOptions: PAYMENT_OPTIONS.filter((candidate) =>
        candidate === option
          ? checked
          : value.paymentOptions.includes(candidate),
      ),
    });
  const available = (option: PaymentOption) =>
    option === "bankTransfer" || configuredProviders[option];

  return (
    <section
      aria-labelledby="workflow-payment-title"
      className="flex flex-col gap-4 border-b p-4 lg:p-5"
    >
      <div className="space-y-1">
        <h2
          className="flex items-center gap-2 font-semibold text-sm"
          id="workflow-payment-title"
        >
          <LandmarkIcon aria-hidden="true" className="size-4" />
          {t("title")}
        </h2>
        <p className="text-muted-foreground text-sm">{t("description")}</p>
      </div>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="sr-only">{t("title")}</legend>
        {PAYMENT_OPTIONS.map((option) => {
          const id = `payment-option-${option}`;
          const isAvailable = available(option);
          return (
            <label
              className="flex items-start gap-3 text-sm"
              htmlFor={id}
              key={option}
            >
              <Checkbox
                checked={value.paymentOptions.includes(option)}
                className="mt-0.5"
                disabled={!isAvailable}
                id={id}
                onCheckedChange={(checked) => toggle(option, checked === true)}
              />
              <span>
                <span className="block font-medium">
                  {t(`options.${option}`)}
                </span>
                <span className="block text-muted-foreground text-xs">
                  {isAvailable ? t(`hints.${option}`) : t("notSetUp")}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>

      {bankTransfer ? (
        <div className="flex flex-col gap-3 rounded-lg bg-muted/50 p-3">
          <p className="font-medium text-sm">{t("account")}</p>
          <Field>
            <FieldLabel htmlFor="payment-bank-name">{t("bankName")}</FieldLabel>
            <Input
              autoComplete="off"
              id="payment-bank-name"
              maxLength={100}
              onChange={(event) =>
                onChange({ ...value, bankName: event.target.value })
              }
              placeholder="GTBank"
              value={value.bankName}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="payment-account-number">
              {t("accountNumber")}
            </FieldLabel>
            <Input
              autoComplete="off"
              id="payment-account-number"
              inputMode="numeric"
              maxLength={40}
              onChange={(event) =>
                onChange({ ...value, bankAccountNumber: event.target.value })
              }
              placeholder="0123456789"
              value={value.bankAccountNumber}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="payment-account-name">
              {t("accountName")}
            </FieldLabel>
            <Input
              autoComplete="off"
              id="payment-account-name"
              maxLength={120}
              onChange={(event) =>
                onChange({ ...value, bankAccountName: event.target.value })
              }
              value={value.bankAccountName}
            />
          </Field>
          {!hasBankDetails(value) &&
          !issues.includes("bankDetailsIncomplete") ? (
            <p className="text-muted-foreground text-xs">{t("noAccountYet")}</p>
          ) : null}
        </div>
      ) : null}

      {issues.length > 0 ? (
        <ul className="list-disc pl-5 text-destructive text-sm" role="alert">
          {issues.map((issue) => (
            <li key={issue}>{t(`issues.${issue}`)}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
