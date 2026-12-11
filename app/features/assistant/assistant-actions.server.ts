import { addConversationNote } from "./assistant-conversations.server";
import {
  paymentDueOn,
  sentDocumentOn,
  shareUrlFor,
} from "./assistant-deals.server";
import type {
  DraftInput,
  SendDocumentDeal,
  SendDocumentPayload,
} from "./assistant-drafts.server";
import {
  dateOnlyToDate,
  describeSendDocumentDeal,
  renderSendDocumentPreview,
  resolveSendDocumentPayload,
} from "./assistant-drafts.server";
import type { UpdateLetterheadResult } from "./assistant-letterhead.server";
import { executeLetterheadChange } from "./assistant-letterhead.server";
import { updateNote } from "./assistant-prompt.server";
import type {
  CreateWorkflowResult,
  SetDefaultTemplateResult,
  WorkflowTranslate,
} from "./assistant-setup.server";
import {
  executeCreateWorkflow,
  executeSetDefaultTemplate,
} from "./assistant-setup.server";
import type { AssistantToolContext } from "./assistant-tool";
import { AssistantToolError } from "./assistant-tool";
import type { ActionCard, DocumentDelivery } from "./assistant-types";
import type { ConfirmOutcome } from "./pending-actions.server";
import {
  cancelPendingAction,
  confirmPendingAction,
  createPendingAction,
  replacePendingActionPayload,
  retrievePendingAction,
} from "./pending-actions.server";
import { paymentMethodName } from "~/features/deals/deal-documents";
import {
  DOCUMENT_TYPE_NAMES,
  deliverDealEffects,
} from "~/features/deals/deal-emails.server";
import {
  recordDealPayment,
  resendDealDocument,
  startDeal,
} from "~/features/deals/deal-engine.server";
import type { PaymentMethod } from "~/features/deals/deals-constants";
import { minorUnitsToMajorString } from "~/features/products/products-format";
import type { AssistantPendingAction, Prisma } from "~/generated/client";
import { prisma } from "~/utils/database.server";

function payloadOf(action: AssistantPendingAction) {
  return action.payload as unknown as SendDocumentPayload;
}

function asJson(payload: SendDocumentPayload) {
  return payload as unknown as Prisma.InputJsonValue;
}

async function draftResult(
  action: AssistantPendingAction,
  deal: SendDocumentDeal,
  organizationId: string,
) {
  const { summary } = await describeSendDocumentDeal(deal, organizationId);
  return {
    ...summary,
    draftId: action.id,
    expiresAt: action.expiresAt.toISOString(),
    payloadHash: action.payloadHash,
    status: "awaitingConfirmation" as const,
    note: "Nothing has been sent. The member sends it with the Send button on the draft card.",
  };
}

export type DocumentDraftResult = Awaited<ReturnType<typeof draftResult>>;

/** Prepares a document to send: a pending action plus what the card shows. */
export async function draftSendDocument(
  input: DraftInput,
  { organizationId, userId, conversationId }: AssistantToolContext,
) {
  const payload = await resolveSendDocumentPayload(input, organizationId);
  const action = await createPendingAction({
    conversationId,
    kind: "sendDocument",
    organizationId,
    payload: asJson(payload),
    userId,
  });
  if (input.bookingId) {
    // Shows on the booking that someone has started on it.
    await prisma.bookingRequest.updateMany({
      data: { status: "drafted" },
      where: { id: input.bookingId, organizationId, status: "new" },
    });
  }
  return await draftResult(action, payload.deal, organizationId);
}

/**
 * Changes a pending draft. Fields left out keep their value; `null` clears
 * the template or due date back to the workflow's. Lines are replaced as a
 * whole when given.
 */
export type DraftChanges = Partial<
  Omit<DraftInput, "templateId" | "dueDate">
> & {
  templateId?: string | null;
  dueDate?: string | null;
};

export async function reviseSendDocumentDraft(
  draftId: string,
  changes: DraftChanges,
  { organizationId, userId }: AssistantToolContext,
) {
  const action = await retrievePendingAction({
    id: draftId,
    organizationId,
    userId,
  });
  if (
    !action ||
    action.kind !== "sendDocument" ||
    action.status !== "pending" ||
    action.expiresAt <= new Date()
  ) {
    throw new AssistantToolError(
      "draftNotFound",
      "That draft can't be changed: it was sent, cancelled or has expired. Draft it again with draft_document.",
    );
  }
  const { templateId, dueDate, ...rest } = changes;
  const merged: DraftInput = { ...payloadOf(action).input, ...rest };
  if (templateId !== undefined) merged.templateId = templateId ?? undefined;
  if (dueDate !== undefined) merged.dueDate = dueDate ?? undefined;

  const payload = await resolveSendDocumentPayload(merged, organizationId);
  const revised = await replacePendingActionPayload({
    id: action.id,
    organizationId,
    payload: asJson(payload),
    userId,
  });
  if (!revised) {
    throw new AssistantToolError(
      "draftNotFound",
      "That draft was sent or expired while it was being changed.",
    );
  }
  return await draftResult(revised, payload.deal, organizationId);
}

/** The pending draft rendered as the customer would see it, or null. */
export async function renderPendingActionPreview({
  id,
  organization,
  userId,
}: {
  id: string;
  organization: {
    id: string;
    name: string;
    imageUrl: string;
    billingEmail: string;
  };
  userId: string;
}) {
  const action = await retrievePendingAction({
    id,
    organizationId: organization.id,
    userId,
  });
  if (!action || action.kind !== "sendDocument") {
    return null;
  }
  const { deal } = payloadOf(action);
  const description = await describeSendDocumentDeal(deal, organization.id);
  return renderSendDocumentPreview(deal, description, organization);
}

/** What confirming a draft produced; stored on the action as its result. */
export type SendDocumentResult = {
  kind: "sendDocument";
  dealId: string;
  documentId: string | null;
  documentNumber: string | null;
  documentType: string | null;
  delivery: DocumentDelivery;
  shareUrl: string | null;
};

export type RecordPaymentResult = {
  kind: "recordPayment";
  dealId: string;
  /** The receipt the workflow issued for it, if it has a receipt step. */
  receiptNumber: string | null;
};

export type ResendDocumentResult = {
  kind: "resendDocument";
  dealId: string;
  documentNumber: string | null;
};

export type AssistantActionResult =
  | SendDocumentResult
  | RecordPaymentResult
  | ResendDocumentResult
  | SetDefaultTemplateResult
  | CreateWorkflowResult
  | UpdateLetterheadResult;

type RecordPaymentPayload = {
  dealId: string;
  stepId: string;
  amountMinor: number;
  currency: string;
  method: PaymentMethod;
  reference: string;
};

type ResendDocumentPayload = { dealId: string; documentId: string };

type Email = { appName: string; replyTo: string };

async function executeSendDocument(
  action: AssistantPendingAction,
  { organizationId, userId }: AssistantToolContext,
  email: Email,
  delivery: DocumentDelivery,
) {
  const { deal } = payloadOf(action);
  const { result: started, effects } = await startDeal({
    actor: { party: "business", userId, via: "assistant" },
    currency: deal.currency,
    customerId: deal.customerId,
    firstDocument: {
      delivery,
      dueAt: deal.dueDate ? dateOnlyToDate(deal.dueDate) : null,
      send: true,
      templateId: deal.templateId,
    },
    eventAt: deal.eventAt ? new Date(deal.eventAt) : null,
    items: deal.items,
    organizationId,
    title: deal.title,
    workflowId: deal.workflowId,
  });
  const document = await prisma.dealDocument.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true, number: true, type: true },
    where: { dealId: started.id },
  });
  const result: SendDocumentResult = {
    dealId: started.id,
    delivery,
    documentId: document?.id ?? null,
    documentNumber: document?.number ?? null,
    documentType: document?.type ?? null,
    kind: "sendDocument",
    shareUrl: shareUrlFor(started),
  };
  const number = result.documentNumber ? ` as ${result.documentNumber}` : "";
  return {
    afterConfirm: async () => {
      await addConversationNote(
        action.conversationId,
        updateNote(
          delivery === "download"
            ? `The member issued draft ${action.id}${number} and downloaded it to share with the customer themselves; nothing was emailed. Deal "${deal.title}" was started.`
            : `The member pressed Send on draft ${action.id}: deal "${deal.title}" was started and its document was sent to the customer${number}.`,
        ),
      );
      // Any later step sent automatically still goes by email.
      await deliverDealEffects(effects, email);
    },
    result,
  };
}

async function executeRecordPayment(
  action: AssistantPendingAction,
  { organizationId, userId }: AssistantToolContext,
  email: Email,
) {
  const payment = action.payload as unknown as RecordPaymentPayload;
  const { effects } = await recordDealPayment({
    actor: { party: "business", userId, via: "assistant" },
    dealId: payment.dealId,
    method: payment.method,
    organizationId,
    reference: payment.reference,
    stepId: payment.stepId,
  });
  const receipt = await prisma.dealDocument.findFirst({
    orderBy: { createdAt: "desc" },
    select: { number: true },
    where: { dealId: payment.dealId, type: "receipt" },
  });
  const result: RecordPaymentResult = {
    dealId: payment.dealId,
    kind: "recordPayment",
    receiptNumber: receipt?.number ?? null,
  };
  return {
    afterConfirm: async () => {
      await addConversationNote(
        action.conversationId,
        updateNote(
          `The member confirmed the payment in request ${action.id}; it's recorded on the deal${result.receiptNumber ? ` and receipt ${result.receiptNumber} was sent` : ""}.`,
        ),
      );
      await deliverDealEffects(effects, email);
    },
    result,
  };
}

async function executeResendDocument(
  action: AssistantPendingAction,
  { organizationId, userId }: AssistantToolContext,
  email: Email,
) {
  const resend = action.payload as unknown as ResendDocumentPayload;
  const { effects } = await resendDealDocument({
    actor: { party: "business", userId, via: "assistant" },
    dealId: resend.dealId,
    documentId: resend.documentId,
    organizationId,
  });
  const document = await prisma.dealDocument.findUnique({
    select: { number: true },
    where: { id: resend.documentId },
  });
  const result: ResendDocumentResult = {
    dealId: resend.dealId,
    documentNumber: document?.number ?? null,
    kind: "resendDocument",
  };
  return {
    afterConfirm: async () => {
      await addConversationNote(
        action.conversationId,
        updateNote(
          `The member confirmed request ${action.id}: ${result.documentNumber ?? "the document"} was emailed to the customer again.`,
        ),
      );
      await deliverDealEffects(effects, email);
    },
    result,
  };
}

/**
 * Runs something the member pressed the button for: sending a draft (by
 * email, or issued for them to download), recording a payment, or resending
 * a document. `payloadHash` must match what they were shown.
 */
export async function confirmAssistantAction({
  actionId,
  organizationId,
  userId,
  payloadHash,
  email,
  delivery = "email",
  translateWorkflow,
}: AssistantToolContext & {
  actionId: string;
  payloadHash: string;
  email: Email;
  /** For drafts only: email it, or issue it for the member to download. */
  delivery?: DocumentDelivery;
  /** Names a new workflow's steps in the member's language. */
  translateWorkflow?: WorkflowTranslate;
}): Promise<ConfirmOutcome> {
  const context = { organizationId, userId };
  return await confirmPendingAction({
    execute: async (action) => {
      switch (action.kind) {
        case "sendDocument":
          return await executeSendDocument(action, context, email, delivery);
        case "recordPayment":
          return await executeRecordPayment(action, context, email);
        case "resendDocument":
          return await executeResendDocument(action, context, email);
        case "setDefaultTemplate":
          return await executeSetDefaultTemplate(action, context);
        case "createWorkflow":
          return await executeCreateWorkflow(
            action,
            context,
            translateWorkflow,
          );
        case "updateLetterhead":
          return await executeLetterheadChange(action, context);
      }
    },
    id: actionId,
    organizationId,
    payloadHash,
    userId,
  });
}

const actionNote =
  "Nothing has happened yet. The member confirms it with the button on the card.";

/** Prepares recording a manual payment for the deal's current payment step. */
export async function draftRecordPayment(
  {
    dealId,
    method,
    reference,
  }: { dealId: string; method: PaymentMethod; reference?: string },
  { organizationId, userId, conversationId }: AssistantToolContext,
) {
  const { deal, owed } = await paymentDueOn({ dealId, organizationId });
  const payload: RecordPaymentPayload = {
    amountMinor: owed.amountMinor,
    currency: deal.currency,
    dealId: deal.id,
    method,
    reference: reference ?? "",
    stepId: owed.stepId,
  };
  const action = await createPendingAction({
    conversationId,
    kind: "recordPayment",
    organizationId,
    payload: payload as unknown as Prisma.InputJsonValue,
    userId,
  });
  return {
    actionId: action.id,
    amount: minorUnitsToMajorString(owed.amountMinor, deal.currency),
    currency: deal.currency,
    customer: deal.customer.name,
    deal: deal.title,
    forDocument: owed.billedBy,
    method: paymentMethodName(method),
    note: actionNote,
    status: "awaitingConfirmation" as const,
  };
}

/** Prepares emailing a sent document to the customer again. */
export async function draftResendDocument(
  { dealId, documentId }: { dealId: string; documentId?: string },
  { organizationId, userId, conversationId }: AssistantToolContext,
) {
  const { deal, document } = await sentDocumentOn({
    dealId,
    documentId,
    organizationId,
  });
  if (!deal.customer.email) {
    throw new AssistantToolError(
      "customerHasNoEmail",
      "This customer has no email address, so the document can't be emailed. Offer share_document for its link instead.",
    );
  }
  const payload: ResendDocumentPayload = {
    dealId: deal.id,
    documentId: document.id,
  };
  const action = await createPendingAction({
    conversationId,
    kind: "resendDocument",
    organizationId,
    payload: payload as unknown as Prisma.InputJsonValue,
    userId,
  });
  return {
    actionId: action.id,
    customer: `${deal.customer.name} <${deal.customer.email}>`,
    document:
      `${DOCUMENT_TYPE_NAMES[document.type as keyof typeof DOCUMENT_TYPE_NAMES] ?? document.type} ${document.number ?? ""}`.trim(),
    note: actionNote,
    status: "awaitingConfirmation" as const,
  };
}

/** The card for a payment or resend waiting for the member, as of now. */
export async function buildActionCard({
  actionId,
  organizationId,
  userId,
}: AssistantToolContext & { actionId: string }): Promise<ActionCard | null> {
  const action = await retrievePendingAction({
    id: actionId,
    organizationId,
    userId,
  });
  if (
    !action ||
    (action.kind !== "recordPayment" && action.kind !== "resendDocument")
  ) {
    return null;
  }
  const { dealId } = action.payload as { dealId: string };
  const deal = await prisma.deal.findFirst({
    include: { customer: { select: { email: true, name: true } } },
    where: { id: dealId, organizationId },
  });
  if (!deal) return null;

  const status: ActionCard["status"] =
    action.status === "confirmed"
      ? "done"
      : action.status === "cancelled"
        ? "cancelled"
        : action.expiresAt <= new Date()
          ? "expired"
          : "pending";
  const base = {
    actionId: action.id,
    customer: deal.customer,
    dealId: deal.id,
    dealTitle: deal.title,
    payloadHash: action.payloadHash,
    status,
  };

  if (action.kind === "recordPayment") {
    const payment = action.payload as unknown as RecordPaymentPayload;
    const step = await prisma.dealStep.findUnique({
      select: { position: true },
      where: { id: payment.stepId },
    });
    const billed = step
      ? await prisma.dealDocument.findFirst({
          orderBy: { step: { position: "desc" } },
          select: { number: true, type: true },
          where: {
            dealId: deal.id,
            sentAt: { not: null },
            step: { position: { lt: step.position } },
          },
        })
      : null;
    const result = action.result as RecordPaymentResult | null;
    return {
      ...base,
      document: null,
      kind: "recordPayment",
      payment: {
        amount: minorUnitsToMajorString(payment.amountMinor, payment.currency),
        currency: payment.currency,
        forDocument: billed
          ? `${DOCUMENT_TYPE_NAMES[billed.type as keyof typeof DOCUMENT_TYPE_NAMES] ?? billed.type} ${billed.number ?? ""}`.trim()
          : null,
        method: payment.method,
        reference: payment.reference,
      },
      receiptNumber: result?.receiptNumber ?? null,
    };
  }

  const resend = action.payload as unknown as ResendDocumentPayload;
  const document = await prisma.dealDocument.findUnique({
    select: { number: true, type: true },
    where: { id: resend.documentId },
  });
  return {
    ...base,
    document: document
      ? {
          label:
            DOCUMENT_TYPE_NAMES[
              document.type as keyof typeof DOCUMENT_TYPE_NAMES
            ] ?? document.type,
          number: document.number,
        }
      : null,
    kind: "resendDocument",
    payment: null,
    receiptNumber: null,
    status: document ? status : "unavailable",
  };
}

/** The card's Cancel button. False when it was no longer pending. */
export async function cancelAssistantDraft({
  draftId,
  organizationId,
  userId,
}: AssistantToolContext & { draftId: string }) {
  const action = await retrievePendingAction({
    id: draftId,
    organizationId,
    userId,
  });
  const cancelled = await cancelPendingAction({
    id: draftId,
    organizationId,
    userId,
  });
  if (cancelled && action) {
    await addConversationNote(
      action.conversationId,
      updateNote(`The member cancelled draft ${draftId}. It won't be sent.`),
    );
  }
  return cancelled;
}

/**
 * The card's template picker: switches the draft's template without asking
 * the model, and tells it on the next message.
 */
export async function changeDraftTemplate({
  draftId,
  templateId,
  organizationId,
  userId,
}: AssistantToolContext & { draftId: string; templateId: string }) {
  const action = await retrievePendingAction({
    id: draftId,
    organizationId,
    userId,
  });
  const draft = await reviseSendDocumentDraft(
    draftId,
    { templateId },
    { organizationId, userId },
  );
  await addConversationNote(
    action?.conversationId ?? null,
    updateNote(
      `The member switched draft ${draftId} to the template "${draft.template.name}" on its card.`,
    ),
  );
  return draft;
}
