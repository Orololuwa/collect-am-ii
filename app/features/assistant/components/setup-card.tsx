import {
  ExternalLinkIcon,
  LayoutTemplateIcon,
  Loader2Icon,
  StampIcon,
  WorkflowIcon,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { href, Link, useFetcher } from "react-router";

import type {
  LetterheadChange,
  SetupCard as SetupCardData,
} from "../assistant-types";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { LetterheadHeader } from "~/features/documents/components/letterhead-parts";
import { googleFontsUrl } from "~/features/documents/letterhead";

type ConfirmData =
  | { ok: true; workflowId?: string; name?: string }
  | { ok: false; error: string };
type CancelData = { ok: true } | { ok: false; error: string };

const STEP_TYPES = [
  "caution",
  "cautionRefund",
  "document",
  "estimate",
  "invoice",
  "orderConfirmation",
  "payment",
  "quote",
  "receipt",
  "salesOrder",
] as const;
type StepType = (typeof STEP_TYPES)[number];

function isStepType(step: string): step is StepType {
  return (STEP_TYPES as readonly string[]).includes(step);
}

const STATUS_VARIANT = {
  cancelled: "outline",
  done: "default",
  expired: "outline",
  pending: "secondary",
  unavailable: "outline",
} as const;

const COLOR_FIELDS = new Set(["mainColor", "accentColor", "textColor"]);

/** One side of a letterhead change, as the member reads it. */
function LetterheadValue({
  change,
  value,
}: {
  change: LetterheadChange;
  value: string | boolean;
}) {
  const { t } = useTranslation("assistant", {
    keyPrefix: "setup.letterhead",
  });
  const { t: tDocuments } = useTranslation("documents");
  if (typeof value === "boolean") return <>{value ? t("on") : t("off")}</>;
  if (COLOR_FIELDS.has(change.field)) {
    if (!value) return <>{t("sameAsMain")}</>;
    return (
      <span className="inline-flex items-center gap-1">
        <span
          aria-hidden="true"
          className="inline-block size-3 rounded-sm border"
          style={{ background: value }}
        />
        <span className="font-mono">{value.toUpperCase()}</span>
      </span>
    );
  }
  if (!value)
    return <span className="text-muted-foreground">{t("empty")}</span>;
  if (change.field === "headerStyle") {
    return (
      <>
        {tDocuments(
          `letterhead.header.styles.${value}` as "letterhead.header.styles.classic",
        )}
      </>
    );
  }
  if (change.field === "logoSize") {
    return <>{t(`logoSizes.${value}` as "logoSizes.medium")}</>;
  }
  return <span className="break-words">{value}</span>;
}

/** The letterhead change: each setting before and after, and the new header. */
function LetterheadChanges({
  letterhead,
}: {
  letterhead: NonNullable<SetupCardData["letterhead"]>;
}) {
  const { t } = useTranslation("assistant", {
    keyPrefix: "setup.letterhead",
  });
  const { preview } = letterhead;
  return (
    <>
      <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
        {letterhead.changes.map((change) => (
          <div className="contents" key={change.field}>
            <dt className="text-muted-foreground">
              {t(`fields.${change.field}`)}
            </dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-1">
              <span className="text-muted-foreground line-through decoration-1">
                <LetterheadValue change={change} value={change.from} />
              </span>
              <span aria-hidden="true" className="text-muted-foreground">
                →
              </span>
              <span className="sr-only">{" to "}</span>
              <LetterheadValue change={change} value={change.to} />
            </dd>
          </div>
        ))}
      </dl>
      <figure className="mt-1 flex flex-col gap-1">
        <figcaption className="text-muted-foreground text-xs">
          {t("preview")}
        </figcaption>
        <link
          href={googleFontsUrl([
            preview.letterhead.headingFont,
            preview.letterhead.bodyFont,
          ])}
          rel="stylesheet"
        />
        <div className="overflow-hidden rounded border bg-white">
          {/* Drawn at half size, so it lays out like a page twice as wide. */}
          <div style={{ width: "200%", zoom: 0.5 }}>
            <LetterheadHeader
              headerStyle={preview.headerStyle}
              letterhead={preview.letterhead}
            />
            <div style={{ height: 16 }} />
          </div>
        </div>
      </figure>
    </>
  );
}

/**
 * A change to how the business works, waiting for the member: a new default
 * template, a workflow created from a sample, or a letterhead change. The button goes straight to
 * the server; the model never presses it.
 */
export function SetupCard({
  card,
  organizationSlug,
  onCardChange,
}: {
  card: SetupCardData;
  organizationSlug: string;
  onCardChange: (card: SetupCardData) => void;
}) {
  const { t } = useTranslation("assistant", { keyPrefix: "setup" });
  const { t: tWorkflows } = useTranslation("workflows");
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
      status: "done",
      template: current.template && { ...current.template, replaces: null },
      workflow: current.workflow && {
        ...current.workflow,
        createdId: confirmed.workflowId ?? current.workflow.createdId,
        name: confirmed.name ?? current.workflow.name,
      },
    });
  }, [confirmed]);
  const cancelled = cancel.data;
  useEffect(() => {
    if (!cancelled?.ok) return;
    const { card: current, onCardChange: update } = latest.current;
    update({ ...current, status: "cancelled" });
  }, [cancelled]);

  const isTemplate = card.kind === "setDefaultTemplate";
  const isLetterhead = card.kind === "updateLetterhead";
  const pending = card.status === "pending";
  const busy = confirm.state !== "idle" || cancel.state !== "idle";
  const error = confirm.data && !confirm.data.ok ? t("errors.generic") : null;
  const workflow = card.workflow;
  const workflowName = workflow
    ? (workflow.name ??
      tWorkflows(
        `samples.${workflow.sampleKey}.name` as "samples.simpleInvoice.name",
      ))
    : "";
  const Icon = isLetterhead
    ? StampIcon
    : isTemplate
      ? LayoutTemplateIcon
      : WorkflowIcon;
  const title = isLetterhead
    ? t("letterhead.title")
    : isTemplate
      ? t("template.title")
      : t("workflow.title");

  return (
    <article
      aria-label={title}
      className="bg-card text-card-foreground rounded-lg border text-sm shadow-xs"
    >
      <header className="flex items-start justify-between gap-3 border-b p-3">
        <div className="flex min-w-0 items-start gap-2">
          <Icon
            aria-hidden="true"
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-medium">{title}</p>
            {!isLetterhead && (
              <p className="text-muted-foreground truncate text-xs">
                {isTemplate ? card.template?.name : workflowName}
              </p>
            )}
          </div>
        </div>
        <Badge variant={STATUS_VARIANT[card.status]}>
          {t(`status.${card.status}`)}
        </Badge>
      </header>

      <div className="flex flex-col gap-1.5 p-3">
        {card.template && (
          <p>
            {card.template.replaces
              ? t("template.replaces", {
                  name: card.template.name,
                  replaces: card.template.replaces,
                  type: card.template.typeLabel.toLowerCase(),
                })
              : t("template.becomes", {
                  name: card.template.name,
                  type: card.template.typeLabel.toLowerCase(),
                })}
          </p>
        )}
        {workflow && (
          <>
            <ol className="flex flex-wrap items-center gap-1 text-xs">
              {workflow.steps.map((step, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: steps repeat
                <li className="flex items-center gap-1" key={index}>
                  {index > 0 && (
                    <span aria-hidden="true" className="text-muted-foreground">
                      →
                    </span>
                  )}
                  <span className="bg-muted rounded px-1.5 py-0.5">
                    {isStepType(step) ? t(`stepTypes.${step}`) : step}
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-muted-foreground text-xs">
              {t("workflow.paysBy", {
                options: workflow.paymentOptions
                  .map((option) =>
                    tWorkflows(
                      `payment.options.${option}` as "payment.options.bankTransfer",
                    ),
                  )
                  .join(", "),
              })}
              {workflow.bankAccount ? ` (${workflow.bankAccount})` : ""}
            </p>
            <p className="text-muted-foreground text-xs">
              {workflow.paymentTermsDays === null
                ? t("workflow.noTerms")
                : t("workflow.terms", {
                    count: workflow.paymentTermsDays,
                    days: workflow.paymentTermsDays,
                  })}
            </p>
          </>
        )}
        {card.letterhead && <LetterheadChanges letterhead={card.letterhead} />}
        {card.status === "done" && (
          <p className="text-muted-foreground text-xs">
            {isLetterhead
              ? t("letterhead.done")
              : isTemplate
                ? t("template.done")
                : t("workflow.done")}
          </p>
        )}
        {(card.status === "expired" || card.status === "cancelled") && (
          <p className="text-muted-foreground text-xs">
            {t(`notes.${card.status}`)}
          </p>
        )}
        {error && (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        )}
      </div>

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
                    {t("saving")}
                  </>
                ) : isLetterhead ? (
                  t("letterhead.confirm")
                ) : isTemplate ? (
                  t("template.confirm")
                ) : (
                  t("workflow.confirm")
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
        {card.template && (
          <Button asChild size="sm" variant="ghost">
            <Link
              to={href("/organizations/:organizationSlug/documents", {
                organizationSlug,
              })}
            >
              {t("template.open")}
              <ExternalLinkIcon aria-hidden="true" />
            </Link>
          </Button>
        )}
        {card.letterhead && (
          <Button asChild size="sm" variant="ghost">
            <Link
              to={href(
                "/organizations/:organizationSlug/documents/letterhead",
                {
                  organizationSlug,
                },
              )}
            >
              {t("letterhead.open")}
              <ExternalLinkIcon aria-hidden="true" />
            </Link>
          </Button>
        )}
        {workflow?.createdId && (
          <Button asChild size="sm" variant="ghost">
            <Link
              to={href(
                "/organizations/:organizationSlug/workflows/:workflowId",
                {
                  organizationSlug,
                  workflowId: workflow.createdId,
                },
              )}
            >
              {t("workflow.open")}
              <ExternalLinkIcon aria-hidden="true" />
            </Link>
          </Button>
        )}
      </footer>
    </article>
  );
}
