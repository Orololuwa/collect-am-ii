import { DownloadIcon, FileTextIcon, Loader2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { href, useFetcher } from "react-router";

import type {
  DocumentDelivery,
  DraftCard as DraftCardData,
} from "../assistant-types";
import { DocumentShareActions } from "./document-share-actions";
import { useDateOnly, useMoney } from "./use-money";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { formatEventAt } from "~/features/deals/event-time";
import { cn } from "~/lib/utils";

type ConfirmData =
  | {
      ok: true;
      dealId: string;
      documentId: string | null;
      documentNumber: string | null;
      delivery: DocumentDelivery;
      shareUrl: string | null;
    }
  | { ok: false; error: string };
type CancelData = { ok: true } | { ok: false; error: string };
type TemplateData =
  | { ok: true; card: DraftCardData | null }
  | { ok: false; error: string };

const CONFIRM_ERRORS = [
  "cancelled",
  "changed",
  "customerNotFound",
  "expired",
  "inProgress",
  "notFound",
  "workflowNotFound",
] as const;
type ConfirmError = (typeof CONFIRM_ERRORS)[number];

function isConfirmError(error: string): error is ConfirmError {
  return (CONFIRM_ERRORS as readonly string[]).includes(error);
}

const STATUS_VARIANT = {
  cancelled: "outline",
  expired: "outline",
  pending: "secondary",
  sent: "default",
  superseded: "outline",
  unavailable: "outline",
} as const;

/**
 * A drafted document in the chat: what it will contain, which template it
 * uses, a preview, and the Send button. Send and Cancel go straight to the
 * server; the model never presses them.
 */
export function DraftCard({
  card,
  organizationSlug,
  onCardChange,
}: {
  card: DraftCardData;
  organizationSlug: string;
  onCardChange: (card: DraftCardData) => void;
}) {
  const { t, i18n } = useTranslation("assistant", { keyPrefix: "card" });
  const money = useMoney(card.summary.currency);
  const formatDate = useDateOnly();
  const [showPreview, setShowPreview] = useState(false);
  const confirm = useFetcher<ConfirmData>();
  const cancel = useFetcher<CancelData>();
  const template = useFetcher<TemplateData>();
  const { summary } = card;

  const routeParams = { actionId: card.draftId, organizationSlug };

  // The effects below run when a request finishes, not when the card or the
  // callback change, so they read both from here.
  const latest = useRef({ card, onCardChange });
  latest.current = { card, onCardChange };

  // Set when this card issued the document for download, so the PDF starts
  // downloading straight away.
  const [justIssued, setJustIssued] = useState(false);
  const confirmed = confirm.data;
  useEffect(() => {
    if (!confirmed?.ok) return;
    const { card: current, onCardChange: update } = latest.current;
    setJustIssued(confirmed.delivery === "download");
    update({
      ...current,
      sent: {
        dealId: confirmed.dealId,
        delivery: confirmed.delivery ?? "email",
        documentId: confirmed.documentId ?? null,
        documentNumber: confirmed.documentNumber,
        shareUrl: confirmed.shareUrl ?? null,
      },
      status: "sent",
    });
  }, [confirmed]);
  const submittingDelivery = confirm.formData?.get("delivery");
  const cancelled = cancel.data;
  useEffect(() => {
    if (!cancelled?.ok) return;
    const { card: current, onCardChange: update } = latest.current;
    update({ ...current, status: "cancelled" });
  }, [cancelled]);
  const switched = template.data;
  useEffect(() => {
    if (switched?.ok && switched.card) {
      latest.current.onCardChange(switched.card);
    }
  }, [switched]);

  const pending = card.status === "pending";
  const busy = confirm.state !== "idle" || cancel.state !== "idle";
  const confirmError =
    confirm.data && !confirm.data.ok
      ? isConfirmError(confirm.data.error)
        ? t(`errors.${confirm.data.error}`)
        : t("errors.generic")
      : null;
  const dueLabel = summary.dueDate
    ? summary.document.type === "invoice"
      ? t("due", { date: formatDate(summary.dueDate) })
      : t("validUntil", { date: formatDate(summary.dueDate) })
    : null;
  const note =
    card.status === "expired" ||
    card.status === "superseded" ||
    card.status === "unavailable"
      ? t(`notes.${card.status}`)
      : null;

  return (
    <article
      aria-label={`${summary.document.label}: ${summary.title}`}
      className={cn(
        "bg-card text-card-foreground rounded-lg border text-sm shadow-xs",
        !pending && card.status !== "sent" && "opacity-75",
      )}
    >
      <header className="flex items-start justify-between gap-3 border-b p-3">
        <div className="flex min-w-0 items-start gap-2">
          <FileTextIcon
            aria-hidden="true"
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-medium">{summary.document.label}</p>
            <p className="text-muted-foreground truncate text-xs">
              {summary.title}
            </p>
          </div>
        </div>
        <Badge variant={STATUS_VARIANT[card.status]}>
          {card.status === "sent" && card.sent?.documentNumber
            ? card.sent.documentNumber
            : t(`status.${card.status}`)}
        </Badge>
      </header>

      <div className="flex flex-col gap-3 p-3">
        <div>
          <p className="text-muted-foreground text-xs">{t("to")}</p>
          <p>
            {summary.customer.name}{" "}
            <span className="text-muted-foreground">
              {summary.customer.email ? ` · ${summary.customer.email}` : ""}
            </span>
          </p>
        </div>

        <ul className="flex flex-col gap-1">
          {summary.lines.map((line, index) => (
            <li
              className="flex justify-between gap-3"
              // Lines have no ids of their own.
              // biome-ignore lint/suspicious/noArrayIndexKey: stable for a card
              key={index}
            >
              <span className="min-w-0">
                {t("quantity", {
                  name: line.name,
                  quantity: line.quantity,
                })}
              </span>
              <span className="tabular-nums">{money(line.total)}</span>
            </li>
          ))}
        </ul>

        <dl className="flex flex-col gap-1 border-t pt-2">
          {Number(summary.totals.discount) > 0 && (
            <div className="text-muted-foreground flex justify-between">
              <dt>{t("discount")}</dt>
              <dd className="tabular-nums">
                −{money(summary.totals.discount)}
              </dd>
            </div>
          )}
          {Number(summary.totals.tax) > 0 && (
            <div className="text-muted-foreground flex justify-between">
              <dt>{t("tax")}</dt>
              <dd className="tabular-nums">{money(summary.totals.tax)}</dd>
            </div>
          )}
          <div className="flex justify-between font-medium">
            <dt>{t("total")}</dt>
            <dd className="tabular-nums">{money(summary.totals.total)}</dd>
          </div>
          {dueLabel && (
            <p className="text-muted-foreground text-xs">{dueLabel}</p>
          )}
          {summary.eventAt ? (
            <p className="text-muted-foreground text-xs">
              {t("event", {
                date: formatEventAt(summary.eventAt, i18n.language),
              })}
            </p>
          ) : null}
        </dl>

        <div className="flex flex-col gap-1.5">
          <p className="text-muted-foreground text-xs">{t("template")}</p>
          {pending && card.templateOptions.length > 1 ? (
            <Select
              disabled={template.state !== "idle"}
              onValueChange={(templateId) =>
                template.submit(
                  { templateId },
                  {
                    action: href(
                      "/organizations/:organizationSlug/assistant/actions/:actionId/template",
                      routeParams,
                    ),
                    method: "POST",
                  },
                )
              }
              value={summary.template.id ?? undefined}
            >
              <SelectTrigger
                aria-label={t("template")}
                className="w-full"
                size="sm"
              >
                <SelectValue placeholder={summary.template.name} />
              </SelectTrigger>
              <SelectContent>
                {(["template", "design"] as const).map((kind, groupIndex) => {
                  const options = card.templateOptions.filter(
                    (option) => option.kind === kind,
                  );
                  if (options.length === 0) return null;
                  return (
                    <SelectGroup key={kind}>
                      {groupIndex > 0 ? <SelectSeparator /> : null}
                      <SelectLabel>
                        {kind === "template"
                          ? t("yourTemplates")
                          : t("builtInDesigns")}
                      </SelectLabel>
                      {options.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  );
                })}
              </SelectContent>
            </Select>
          ) : (
            <p>{summary.template.name}</p>
          )}
          <p className="text-muted-foreground text-xs">
            {summary.template.reason}
          </p>
          {template.data && !template.data.ok && (
            <p className="text-destructive text-xs" role="alert">
              {t("templateChangeFailed")}
            </p>
          )}
        </div>

        {card.status !== "superseded" && (
          <div>
            <Button
              aria-expanded={showPreview}
              className="h-auto px-0"
              onClick={() => setShowPreview((open) => !open)}
              size="sm"
              type="button"
              variant="link"
            >
              {showPreview ? t("hidePreview") : t("showPreview")}
            </Button>
            {showPreview && (
              <iframe
                className="mt-2 h-[28rem] w-full rounded-md border bg-white"
                // Re-render when the draft changes.
                key={card.payloadHash}
                // Same-origin so the login cookie goes along; scripts stay off.
                sandbox="allow-same-origin"
                src={`${href(
                  "/organizations/:organizationSlug/assistant/actions/:actionId/preview",
                  routeParams,
                )}?v=${card.payloadHash.slice(0, 12)}`}
                title={t("previewTitle", { title: summary.title })}
              />
            )}
          </div>
        )}

        {note && <p className="text-muted-foreground text-xs">{note}</p>}
        {card.status === "cancelled" && (
          <p className="text-muted-foreground text-xs">{t("cancelled")}</p>
        )}
        {confirmError && (
          <p className="text-destructive text-xs" role="alert">
            {confirmError}
          </p>
        )}
      </div>

      {pending && (
        <footer className="flex flex-wrap items-center gap-2 border-t p-3">
          <confirm.Form
            action={href(
              "/organizations/:organizationSlug/assistant/actions/:actionId/confirm",
              routeParams,
            )}
            method="POST"
          >
            <input name="payloadHash" type="hidden" value={card.payloadHash} />
            <div className="flex flex-wrap gap-2">
              {summary.customer.email ? (
                <Button
                  disabled={busy}
                  name="delivery"
                  size="sm"
                  type="submit"
                  value="email"
                >
                  {submittingDelivery === "email" ? (
                    <>
                      <Loader2Icon
                        aria-hidden="true"
                        className="animate-spin"
                      />
                      {t("sending")}
                    </>
                  ) : (
                    t("send", { name: summary.customer.name })
                  )}
                </Button>
              ) : null}
              <Button
                disabled={busy}
                name="delivery"
                size="sm"
                title={t("issueAndDownloadHint")}
                type="submit"
                value="download"
                variant="outline"
              >
                {submittingDelivery === "download" ? (
                  <>
                    <Loader2Icon aria-hidden="true" className="animate-spin" />
                    {t("issuing")}
                  </>
                ) : (
                  <>
                    <DownloadIcon aria-hidden="true" />
                    {t("issueAndDownload")}
                  </>
                )}
              </Button>
            </div>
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
        </footer>
      )}

      {card.status === "sent" && card.sent && (
        <footer className="flex flex-col gap-2 border-t p-3">
          <span>
            {card.sent.delivery === "download"
              ? t("issuedAs", { number: card.sent.documentNumber ?? "" })
              : card.sent.documentNumber
                ? t("sentAs", { number: card.sent.documentNumber })
                : t("sentNoNumber")}
          </span>
          <DocumentShareActions
            autoDownload={justIssued}
            dealId={card.sent.dealId}
            documentId={card.sent.documentId}
            organizationSlug={organizationSlug}
            shareUrl={card.sent.shareUrl}
          />
        </footer>
      )}
    </article>
  );
}
