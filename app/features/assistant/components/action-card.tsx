import {
  ExternalLinkIcon,
  Loader2Icon,
  MailIcon,
  WalletIcon,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { href, Link, useFetcher } from "react-router";

import type { ActionCard as ActionCardData } from "../assistant-types";
import { useMoney } from "./use-money";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";

type ConfirmData =
  | { ok: true; receiptNumber?: string | null }
  | { ok: false; error: string };
type CancelData = { ok: true } | { ok: false; error: string };

const CONFIRM_ERRORS = [
  "cancelled",
  "changed",
  "dealClosed",
  "dealNotFound",
  "documentNotSent",
  "expired",
  "inProgress",
  "notFound",
  "notPaymentStep",
] as const;
type ConfirmError = (typeof CONFIRM_ERRORS)[number];

function isConfirmError(error: string): error is ConfirmError {
  return (CONFIRM_ERRORS as readonly string[]).includes(error);
}

const PAYMENT_METHODS = [
  "bankTransfer",
  "card",
  "cash",
  "mobileMoney",
  "other",
] as const;
type PaymentMethod = (typeof PAYMENT_METHODS)[number];

function isPaymentMethod(method: string): method is PaymentMethod {
  return (PAYMENT_METHODS as readonly string[]).includes(method);
}

const STATUS_VARIANT = {
  cancelled: "outline",
  done: "default",
  expired: "outline",
  pending: "secondary",
  unavailable: "outline",
} as const;

/**
 * A change to an existing deal that waits for the member: recording a
 * payment, or emailing a document again. The button goes straight to the
 * server; the model never presses it.
 */
export function ActionCard({
  card,
  organizationSlug,
  onCardChange,
}: {
  card: ActionCardData;
  organizationSlug: string;
  onCardChange: (card: ActionCardData) => void;
}) {
  const { t } = useTranslation("assistant", { keyPrefix: "action" });
  const money = useMoney(card.payment?.currency ?? "NGN");
  const confirm = useFetcher<ConfirmData>();
  const cancel = useFetcher<CancelData>();
  const routeParams = { actionId: card.actionId, organizationSlug };

  const latest = useRef({ card, onCardChange });
  latest.current = { card, onCardChange };
  const confirmed = confirm.data;
  useEffect(() => {
    if (!confirmed?.ok) return;
    const { card: current, onCardChange: update } = latest.current;
    update({
      ...current,
      receiptNumber: confirmed.receiptNumber ?? current.receiptNumber,
      status: "done",
    });
  }, [confirmed]);
  const cancelled = cancel.data;
  useEffect(() => {
    if (!cancelled?.ok) return;
    const { card: current, onCardChange: update } = latest.current;
    update({ ...current, status: "cancelled" });
  }, [cancelled]);

  const isPayment = card.kind === "recordPayment";
  const pending = card.status === "pending";
  const busy = confirm.state !== "idle" || cancel.state !== "idle";
  const error =
    confirm.data && !confirm.data.ok
      ? isConfirmError(confirm.data.error)
        ? t(`errors.${confirm.data.error}`)
        : t("errors.generic")
      : null;
  const Icon = isPayment ? WalletIcon : MailIcon;

  return (
    <article
      aria-label={isPayment ? t("payment.title") : t("resend.title")}
      className="bg-card text-card-foreground rounded-lg border text-sm shadow-xs"
    >
      <header className="flex items-start justify-between gap-3 border-b p-3">
        <div className="flex min-w-0 items-start gap-2">
          <Icon
            aria-hidden="true"
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-medium">
              {isPayment ? t("payment.title") : t("resend.title")}
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {card.dealTitle} · {card.customer.name}
            </p>
          </div>
        </div>
        <Badge variant={STATUS_VARIANT[card.status]}>
          {t(`status.${card.status}`)}
        </Badge>
      </header>

      <dl className="flex flex-col gap-1.5 p-3">
        {card.payment && (
          <>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("payment.amount")}</dt>
              <dd className="font-medium tabular-nums">
                {money(card.payment.amount)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("payment.method")}</dt>
              <dd>
                {isPaymentMethod(card.payment.method)
                  ? t(`paymentMethods.${card.payment.method}`)
                  : card.payment.method}
              </dd>
            </div>
            {card.payment.reference && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {t("payment.reference")}
                </dt>
                <dd className="truncate">{card.payment.reference}</dd>
              </div>
            )}
            {card.payment.forDocument && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t("payment.for")}</dt>
                <dd>{card.payment.forDocument}</dd>
              </div>
            )}
          </>
        )}
        {card.document && (
          <>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("resend.document")}</dt>
              <dd>
                {card.document.label} {card.document.number ?? ""}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("resend.to")}</dt>
              <dd className="truncate">{card.customer.email ?? "—"}</dd>
            </div>
          </>
        )}
        {card.status === "done" && (
          <p className="text-muted-foreground pt-1 text-xs">
            {isPayment
              ? card.receiptNumber
                ? t("payment.doneWithReceipt", { number: card.receiptNumber })
                : t("payment.done")
              : t("resend.done")}
          </p>
        )}
        {card.status === "expired" && (
          <p className="text-muted-foreground pt-1 text-xs">
            {t("notes.expired")}
          </p>
        )}
        {card.status === "cancelled" && (
          <p className="text-muted-foreground pt-1 text-xs">
            {t("notes.cancelled")}
          </p>
        )}
        {error && (
          <p className="text-destructive pt-1 text-xs" role="alert">
            {error}
          </p>
        )}
      </dl>

      <footer className="flex flex-wrap items-center gap-2 border-t p-3">
        {pending && (
          <>
            <confirm.Form
              action={href(
                "/organizations/:organizationSlug/assistant/actions/:actionId/confirm",
                routeParams,
              )}
              method="POST"
            >
              <input
                name="payloadHash"
                type="hidden"
                value={card.payloadHash}
              />
              <Button disabled={busy} size="sm" type="submit">
                {confirm.state !== "idle" ? (
                  <>
                    <Loader2Icon aria-hidden="true" className="animate-spin" />
                    {isPayment
                      ? t("payment.confirming")
                      : t("resend.confirming")}
                  </>
                ) : isPayment ? (
                  t("payment.confirm")
                ) : (
                  t("resend.confirm", { name: card.customer.name })
                )}
              </Button>
            </confirm.Form>
            <cancel.Form
              action={href(
                "/organizations/:organizationSlug/assistant/actions/:actionId/cancel",
                routeParams,
              )}
              method="POST"
            >
              <Button disabled={busy} size="sm" type="submit" variant="ghost">
                {t("cancel")}
              </Button>
            </cancel.Form>
          </>
        )}
        <Button asChild size="sm" variant="ghost">
          <Link
            to={href("/organizations/:organizationSlug/deals/:dealId", {
              dealId: card.dealId,
              organizationSlug,
            })}
          >
            {t("openDeal")}
            <ExternalLinkIcon aria-hidden="true" />
          </Link>
        </Button>
      </footer>
    </article>
  );
}
