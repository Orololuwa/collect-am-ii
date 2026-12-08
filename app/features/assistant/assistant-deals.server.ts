import { AssistantToolError } from "./assistant-tool";
import type { DocumentCard } from "./assistant-types";
import type { DealDocumentType } from "~/features/deals/deal-documents";
import { DOCUMENT_TYPE_NAMES } from "~/features/deals/deal-emails.server";
import { createDealShareUrl } from "~/features/deals/deal-share-link.server";
import { minorUnitsToMajorString } from "~/features/products/products-format";
import type { Prisma } from "~/generated/client";
import { prisma } from "~/utils/database.server";

const dealInclude = {
  customer: { select: { email: true, id: true, name: true, phone: true } },
  steps: {
    include: {
      document: {
        include: {
          versions: {
            select: { totalMinor: true },
            where: { state: "current" },
          },
        },
      },
    },
    orderBy: { position: "asc" },
  },
} satisfies Prisma.DealInclude;

type LoadedDeal = Prisma.DealGetPayload<{ include: typeof dealInclude }>;
type LoadedStep = LoadedDeal["steps"][number];
type LoadedDocument = NonNullable<LoadedStep["document"]>;

function documentLabel(type: string) {
  return DOCUMENT_TYPE_NAMES[type as DealDocumentType] ?? type;
}

function dateOnly(date: Date | null | undefined) {
  return date ? date.toISOString().slice(0, 10) : null;
}

/** The customer's page for the deal, unless its link was switched off. */
export function shareUrlFor(deal: {
  id: string;
  shareNonce: string;
  shareRevokedAt: Date | null;
}) {
  return deal.shareRevokedAt ? null : createDealShareUrl(deal);
}

function documentTotal(document: LoadedDocument) {
  return document.versions[0]?.totalMinor ?? 0;
}

/**
 * What the customer owes right now: the unpaid part of the deal's current
 * payment step, and whether the document it pays for is past its due date.
 */
function owing(deal: LoadedDeal, now = new Date()) {
  const active = deal.steps.find((step) => step.status === "active");
  if (
    deal.status !== "open" ||
    !active ||
    (active.kind !== "payment" && active.kind !== "caution")
  ) {
    return null;
  }
  const amountMinor = Math.max(
    0,
    (active.amountDueMinor ?? 0) - (active.amountPaidMinor ?? 0),
  );
  const billed = [...deal.steps]
    .reverse()
    .find(
      (step) => step.position < active.position && step.document?.sentAt,
    )?.document;
  return {
    amountMinor,
    billedBy: billed
      ? `${documentLabel(billed.type)} ${billed.number ?? ""}`.trim()
      : null,
    dueDate: dateOnly(billed?.dueAt),
    overdue: Boolean(billed?.dueAt && billed.dueAt < now),
    stepId: active.id,
    stepName: active.name,
  };
}

function money(amountMinor: number, currency: string) {
  return minorUnitsToMajorString(amountMinor, currency);
}

function latestDocument(deal: LoadedDeal) {
  return [...deal.steps].reverse().find((step) => step.document)?.document;
}

function documentView(document: LoadedDocument, currency: string) {
  return {
    dueDate: dateOnly(document.dueAt),
    id: document.id,
    label: documentLabel(document.type),
    number: document.number,
    sentDate: dateOnly(document.sentAt),
    status: document.status,
    total: money(documentTotal(document), currency),
    type: document.type,
  };
}

export async function listDealsForAssistant({
  organizationId,
  status,
  customerId,
  query,
  owingOnly,
  limit,
}: {
  organizationId: string;
  status: "open" | "closed" | "all";
  customerId?: string;
  query?: string;
  owingOnly: boolean;
  limit: number;
}) {
  const deals = await prisma.deal.findMany({
    include: dealInclude,
    orderBy: { updatedAt: "desc" },
    // "Who owes me" looks at every open deal; the limit applies afterwards.
    take: owingOnly ? 500 : limit,
    where: {
      organizationId,
      ...(owingOnly || status === "open"
        ? { status: "open" }
        : status === "closed"
          ? { status: { not: "open" } }
          : {}),
      ...(customerId ? { customerId } : {}),
      ...(query
        ? {
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { customer: { name: { contains: query, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
  });

  const now = new Date();
  const rows = deals
    .map((deal) => ({ deal, owed: owing(deal, now) }))
    .filter(({ owed }) => !owingOnly || (owed && owed.amountMinor > 0));

  const totals = new Map<string, number>();
  for (const { deal, owed } of rows) {
    if (owed) {
      totals.set(
        deal.currency,
        (totals.get(deal.currency) ?? 0) + owed.amountMinor,
      );
    }
  }

  return {
    deals: rows.slice(0, limit).map(({ deal, owed }) => {
      const latest = latestDocument(deal);
      const current = deal.steps.find((step) => step.status === "active");
      return {
        currency: deal.currency,
        currentStep: current
          ? { kind: current.kind, name: current.name }
          : null,
        customer: { id: deal.customer.id, name: deal.customer.name },
        id: deal.id,
        latestDocument: latest ? documentView(latest, deal.currency) : null,
        owed: owed
          ? {
              amount: money(owed.amountMinor, deal.currency),
              billedBy: owed.billedBy,
              dueDate: owed.dueDate,
              overdue: owed.overdue,
            }
          : null,
        status: deal.status,
        title: deal.title,
        workflow: deal.workflowName,
      };
    }),
    matched: rows.length,
    totalOwed: [...totals.entries()].map(([currency, amountMinor]) => ({
      amount: money(amountMinor, currency),
      currency,
    })),
  };
}

async function loadDeal(organizationId: string, dealId: string) {
  const deal = await prisma.deal.findFirst({
    include: dealInclude,
    where: { id: dealId, organizationId },
  });
  if (!deal) {
    throw new AssistantToolError(
      "dealNotFound",
      "There's no deal with that id. Call list_deals.",
    );
  }
  return deal;
}

export async function getDealForAssistant({
  organizationId,
  dealId,
}: {
  organizationId: string;
  dealId: string;
}) {
  const deal = await loadDeal(organizationId, dealId);
  const owed = owing(deal);
  return {
    currency: deal.currency,
    customer: deal.customer,
    id: deal.id,
    owed: owed
      ? {
          amount: money(owed.amountMinor, deal.currency),
          billedBy: owed.billedBy,
          dueDate: owed.dueDate,
          overdue: owed.overdue,
        }
      : null,
    status: deal.status,
    steps: deal.steps.map((step) => ({
      amountDue:
        step.amountDueMinor === null
          ? null
          : money(step.amountDueMinor, deal.currency),
      amountPaid:
        step.amountPaidMinor === null
          ? null
          : money(step.amountPaidMinor, deal.currency),
      document: step.document
        ? documentView(step.document, deal.currency)
        : null,
      kind: step.kind,
      name: step.name,
      paidDate: dateOnly(step.paidAt),
      paymentMethod: step.paymentMethod || null,
      status: step.status,
    })),
    title: deal.title,
    workflow: deal.workflowName,
  };
}

/** What record_payment would settle on a deal, or an error saying why not. */
export async function paymentDueOn({
  organizationId,
  dealId,
}: {
  organizationId: string;
  dealId: string;
}) {
  const deal = await loadDeal(organizationId, dealId);
  const owed = owing(deal);
  if (!owed) {
    const current = deal.steps.find((step) => step.status === "active");
    throw new AssistantToolError(
      "notAwaitingPayment",
      deal.status === "open"
        ? `This deal isn't waiting for a payment; its current step is "${current?.name ?? "none"}".`
        : `This deal is ${deal.status}, so there's nothing to pay.`,
    );
  }
  return { deal, owed };
}

/** A sent document on a deal, for resending or sharing. */
export async function sentDocumentOn({
  organizationId,
  dealId,
  documentId,
}: {
  organizationId: string;
  dealId: string;
  documentId?: string;
}) {
  const deal = await loadDeal(organizationId, dealId);
  const sent = deal.steps.flatMap((step) =>
    step.document?.sentAt ? [step.document] : [],
  );
  const document = documentId
    ? sent.find((entry) => entry.id === documentId)
    : sent.at(-1);
  if (!document) {
    throw new AssistantToolError(
      "documentNotSent",
      documentId
        ? "That document hasn't been sent yet, or isn't on this deal."
        : "This deal has no sent documents yet.",
    );
  }
  return { deal, document };
}

/** The card for downloading or sharing a sent document. */
export async function buildDocumentCard({
  organizationId,
  dealId,
  documentId,
}: {
  organizationId: string;
  dealId: string;
  documentId?: string;
}): Promise<DocumentCard> {
  const { deal, document } = await sentDocumentOn({
    dealId,
    documentId,
    organizationId,
  });
  return {
    currency: deal.currency,
    customer: { email: deal.customer.email, name: deal.customer.name },
    dealId: deal.id,
    dealTitle: deal.title,
    documentId: document.id,
    dueDate: dateOnly(document.dueAt),
    label: documentLabel(document.type),
    number: document.number,
    shareUrl: shareUrlFor(deal) ?? "",
    status: document.status,
    total: money(documentTotal(document), deal.currency),
  };
}
