import { addConversationNote } from "./assistant-conversations.server";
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
import { updateNote } from "./assistant-prompt.server";
import type { AssistantToolContext } from "./assistant-tool";
import { AssistantToolError } from "./assistant-tool";
import type { ConfirmOutcome } from "./pending-actions.server";
import {
  cancelPendingAction,
  confirmPendingAction,
  createPendingAction,
  replacePendingActionPayload,
  retrievePendingAction,
} from "./pending-actions.server";
import { deliverDealEffects } from "~/features/deals/deal-emails.server";
import { startDeal } from "~/features/deals/deal-engine.server";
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
  dealId: string;
  documentId: string | null;
  documentNumber: string | null;
  documentType: string | null;
};

/**
 * Runs a draft the member pressed Send on: starts the deal and sends its first
 * document in one transaction, then emails the customer. `payloadHash` must
 * match the draft the member saw.
 */
export async function confirmAssistantAction({
  actionId,
  organizationId,
  userId,
  payloadHash,
  email,
}: AssistantToolContext & {
  actionId: string;
  payloadHash: string;
  email: { appName: string; replyTo: string };
}): Promise<ConfirmOutcome> {
  return await confirmPendingAction({
    execute: async (action) => {
      const { deal } = payloadOf(action);
      const { result: started, effects } = await startDeal({
        actor: { party: "business", userId, via: "assistant" },
        currency: deal.currency,
        customerId: deal.customerId,
        firstDocument: {
          dueAt: deal.dueDate ? dateOnlyToDate(deal.dueDate) : null,
          send: true,
          templateId: deal.templateId,
        },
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
        documentId: document?.id ?? null,
        documentNumber: document?.number ?? null,
        documentType: document?.type ?? null,
      };
      return {
        afterConfirm: async () => {
          await addConversationNote(
            action.conversationId,
            updateNote(
              `The member pressed Send on draft ${action.id}: deal "${deal.title}" was started and its document was sent to the customer${result.documentNumber ? ` as ${result.documentNumber}` : ""}.`,
            ),
          );
          await deliverDealEffects(effects, email);
        },
        result,
      };
    },
    id: actionId,
    organizationId,
    payloadHash,
    userId,
  });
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
