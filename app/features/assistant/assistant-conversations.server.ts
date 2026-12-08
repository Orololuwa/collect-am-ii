import type {
  DocumentDraftResult,
  SendDocumentResult,
} from "./assistant-actions.server";
import { buildActionCard } from "./assistant-actions.server";
import { buildDocumentCard, shareUrlFor } from "./assistant-deals.server";
import type { SendDocumentPayload } from "./assistant-drafts.server";
import { describeSendDocumentDeal } from "./assistant-drafts.server";
import type {
  AssistantContentBlock,
  AssistantMessageParam,
  AssistantReply,
} from "./assistant-model.server";
import { estimateCostMicros } from "./assistant-model.server";
import { buildSetupCard } from "./assistant-setup.server";
import type {
  ChatItem,
  DocumentCard,
  DraftCard,
  SentDocument,
} from "./assistant-types";
import type { AssistantMessageRole, Prisma } from "~/generated/client";
import { prisma } from "~/utils/database.server";

type Owner = { organizationId: string; userId: string };

/** Messages an organization may send per UTC day. */
export function dailyMessageLimit() {
  const configured = Number(process.env.ASSISTANT_DAILY_MESSAGE_LIMIT);
  return Number.isInteger(configured) && configured > 0 ? configured : 100;
}

function startOfUtcDay(now = new Date()) {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

/** Messages the organization's members have typed today (UTC). */
export async function countMessagesToday(organizationId: string) {
  return await prisma.assistantMessage.count({
    where: {
      conversation: { organizationId },
      createdAt: { gte: startOfUtcDay() },
      role: "user",
      text: { not: "" },
    },
  });
}

export async function createConversation({
  organizationId,
  userId,
  title,
}: Owner & { title: string }) {
  return await prisma.assistantConversation.create({
    data: { organizationId, title: title.slice(0, 80), userId },
  });
}

/** A conversation, only for the member who started it. */
export async function retrieveConversation({
  id,
  organizationId,
  userId,
}: Owner & { id: string }) {
  return await prisma.assistantConversation.findFirst({
    where: { id, organizationId, userId },
  });
}

export async function listConversations({
  organizationId,
  userId,
  take = 30,
}: Owner & { take?: number }) {
  return await prisma.assistantConversation.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, updatedAt: true },
    take,
    where: { organizationId, userId },
  });
}

export async function appendMessage({
  conversationId,
  role,
  content,
  text = "",
}: {
  conversationId: string;
  role: AssistantMessageRole;
  content: AssistantContentBlock[];
  text?: string;
}) {
  const [message] = await prisma.$transaction([
    prisma.assistantMessage.create({
      data: {
        content: content as unknown as Prisma.InputJsonValue,
        conversationId,
        role,
        text,
      },
    }),
    prisma.assistantConversation.update({
      data: { updatedAt: new Date() },
      where: { id: conversationId },
    }),
  ]);
  return message;
}

async function loadMessages(conversationId: string) {
  return await prisma.assistantMessage.findMany({
    orderBy: { sequence: "asc" },
    where: { conversationId },
  });
}

function blocksOf(content: unknown): AssistantContentBlock[] {
  return Array.isArray(content) ? (content as AssistantContentBlock[]) : [];
}

function toolUseIds(content: unknown) {
  return blocksOf(content).flatMap((block) =>
    block.type === "tool_use" ? [block.id] : [],
  );
}

function toolResultIds(content: unknown) {
  return new Set(
    blocksOf(content).flatMap((block) =>
      block.type === "tool_result" ? [block.tool_use_id] : [],
    ),
  );
}

/**
 * The conversation in the Claude API's shape. A turn cut off between a tool
 * call and its result (a closed tab, a crash) gets an error result, so the
 * history stays valid.
 */
export async function loadHistory(
  conversationId: string,
): Promise<AssistantMessageParam[]> {
  const stored = await loadMessages(conversationId);
  const history: AssistantMessageParam[] = [];
  stored.forEach((message, index) => {
    history.push({
      content: blocksOf(message.content),
      role: message.role,
    } as AssistantMessageParam);
    const pending = toolUseIds(message.content);
    if (message.role !== "assistant" || pending.length === 0) return;
    const answered = toolResultIds(stored[index + 1]?.content);
    const missing = pending.filter((id) => !answered.has(id));
    if (missing.length > 0) {
      history.push({
        content: missing.map((id) => ({
          content: "Interrupted before this tool ran.",
          is_error: true,
          tool_use_id: id,
          type: "tool_result" as const,
        })),
        role: "user",
      });
    }
  });
  return history;
}

export async function addConversationNote(
  conversationId: string | null,
  note: string,
) {
  if (!conversationId) return;
  await prisma.assistantConversation.update({
    data: { pendingNotes: { push: note } },
    where: { id: conversationId },
  });
}

/** Returns the notes the model hasn't seen yet and clears them. */
export async function takeConversationNotes(conversationId: string) {
  const conversation = await prisma.assistantConversation.findUniqueOrThrow({
    select: { pendingNotes: true },
    where: { id: conversationId },
  });
  if (conversation.pendingNotes.length > 0) {
    await prisma.assistantConversation.update({
      data: { pendingNotes: [] },
      where: { id: conversationId },
    });
  }
  return conversation.pendingNotes;
}

export async function recordUsage({
  organizationId,
  userId,
  conversationId,
  model,
  usage,
}: Owner & {
  conversationId: string;
  /** The model that answered, as the API reports it. */
  model: string;
  usage: AssistantReply["usage"];
}) {
  await prisma.assistantUsage.create({
    data: {
      cacheReadTokens: usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
      conversationId,
      costMicros: estimateCostMicros(usage, model),
      inputTokens: usage.input_tokens,
      model,
      organizationId,
      outputTokens: usage.output_tokens,
      userId,
    },
  });
}

/**
 * The current state of a draft's card: its latest lines and template (it may
 * have been changed from the card itself) and whether it was sent.
 */
export async function buildDraftCard({
  draftId,
  organizationId,
  userId,
  fallback,
}: Owner & {
  draftId: string;
  /** What the tool returned, shown if the draft can't be rebuilt. */
  fallback?: DocumentDraftResult;
}): Promise<DraftCard | null> {
  const action = await prisma.assistantPendingAction.findFirst({
    where: { id: draftId, organizationId, userId },
  });
  if (!action || action.kind !== "sendDocument") return null;

  const { deal } = action.payload as unknown as SendDocumentPayload;
  const status: DraftCard["status"] =
    action.status === "confirmed"
      ? "sent"
      : action.status === "cancelled"
        ? "cancelled"
        : action.expiresAt <= new Date()
          ? "expired"
          : "pending";
  const result = action.result as Partial<SendDocumentResult> | null;
  let sent: SentDocument | null = null;
  if (status === "sent" && result?.dealId) {
    const sentDeal = await prisma.deal.findUnique({
      select: { id: true, shareNonce: true, shareRevokedAt: true },
      where: { id: result.dealId },
    });
    sent = {
      dealId: result.dealId,
      delivery: result.delivery ?? "email",
      documentId: result.documentId ?? null,
      documentNumber: result.documentNumber ?? null,
      shareUrl: sentDeal ? shareUrlFor(sentDeal) : null,
    };
  }

  try {
    const { summary, type } = await describeSendDocumentDeal(
      deal,
      organizationId,
    );
    const templateOptions = await prisma.template.findMany({
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
      select: { id: true, isDefault: true, name: true },
      where: { organizationId, type },
    });
    return {
      draftId,
      payloadHash: action.payloadHash,
      sent,
      status,
      summary,
      templateOptions,
    };
  } catch {
    if (!fallback) return null;
    const {
      draftId: _id,
      payloadHash,
      expiresAt: _expiresAt,
      status: _status,
      note: _note,
      ...summary
    } = fallback;
    return {
      draftId,
      payloadHash,
      sent,
      status: status === "pending" ? "unavailable" : status,
      summary,
      templateOptions: [],
    };
  }
}

const DRAFT_TOOLS = new Set(["draft_document", "revise_draft"]);
const ACTION_TOOLS = new Set(["record_payment", "resend_document"]);
const SETUP_TOOLS = new Set(["set_default_template", "create_workflow"]);

function parseToolResult(content: unknown): unknown {
  const text =
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content
            .map((part: { type?: string; text?: string }) =>
              part.type === "text" ? (part.text ?? "") : "",
            )
            .join("")
        : "";
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The stored conversation as chat items, with drafts brought up to date. */
export async function buildChatItems({
  conversationId,
  organizationId,
  userId,
}: Owner & { conversationId: string }): Promise<ChatItem[]> {
  const stored = await loadMessages(conversationId);
  const items: ChatItem[] = [];
  const toolItems = new Map<string, Extract<ChatItem, { kind: "tool" }>>();
  const toolNames = new Map<string, string>();
  const drafts: { index: number; draft: DocumentDraftResult }[] = [];
  const cards: {
    index: number;
    resolve: () => Promise<ChatItem | null>;
  }[] = [];

  for (const message of stored) {
    if (message.role === "user") {
      if (message.text) {
        items.push({ id: message.id, kind: "user", text: message.text });
      }
      for (const block of blocksOf(message.content)) {
        if (block.type !== "tool_result") continue;
        const tool = toolItems.get(block.tool_use_id);
        if (tool) tool.status = block.is_error ? "failed" : "done";
        const name = toolNames.get(block.tool_use_id);
        const itemId = `${message.id}-${block.tool_use_id}`;
        if (!block.is_error && name && ACTION_TOOLS.has(name)) {
          const data = parseToolResult(block.content) as {
            actionId?: string;
          } | null;
          const actionId = data?.actionId;
          if (actionId) {
            cards.push({
              index: items.length,
              resolve: async () => {
                const card = await buildActionCard({
                  actionId,
                  organizationId,
                  userId,
                });
                return card ? { card, id: itemId, kind: "action" } : null;
              },
            });
            items.push(null as unknown as ChatItem);
          }
        }
        if (!block.is_error && name && SETUP_TOOLS.has(name)) {
          const data = parseToolResult(block.content) as {
            actionId?: string;
          } | null;
          const actionId = data?.actionId;
          if (actionId) {
            cards.push({
              index: items.length,
              resolve: async () => {
                const card = await buildSetupCard({
                  actionId,
                  organizationId,
                  userId,
                });
                return card ? { card, id: itemId, kind: "setup" } : null;
              },
            });
            items.push(null as unknown as ChatItem);
          }
        }
        if (!block.is_error && name === "share_document") {
          const data = parseToolResult(block.content) as DocumentCard | null;
          if (data?.dealId && data.documentId) {
            cards.push({
              index: items.length,
              resolve: async () => {
                const card = await buildDocumentCard({
                  dealId: data.dealId,
                  documentId: data.documentId,
                  organizationId,
                }).catch(() => data);
                return { card, id: itemId, kind: "document" };
              },
            });
            items.push(null as unknown as ChatItem);
          }
        }
        if (!block.is_error && name && DRAFT_TOOLS.has(name)) {
          const draft = parseToolResult(block.content) as DocumentDraftResult;
          if (draft?.draftId) {
            drafts.push({ draft, index: items.length });
            items.push({
              card: null as unknown as DraftCard,
              id: itemId,
              kind: "draft",
            });
          }
        }
      }
      continue;
    }
    blocksOf(message.content).forEach((block, index) => {
      if (block.type === "text" && block.text.trim()) {
        items.push({
          id: `${message.id}-${index}`,
          kind: "assistant",
          text: block.text,
        });
      }
      if (block.type === "tool_use") {
        const tool = {
          id: block.id,
          kind: "tool" as const,
          name: block.name,
          status: "failed" as "running" | "done" | "failed",
        };
        toolItems.set(block.id, tool);
        toolNames.set(block.id, block.name);
        items.push(tool);
      }
    });
  }

  // Only the last card of each draft is live; earlier ones were revised.
  const lastIndex = new Map<string, number>();
  for (const { draft, index } of drafts) lastIndex.set(draft.draftId, index);
  const removed = new Set<number>();
  for (const { draft, index } of drafts) {
    const card = await buildDraftCard({
      draftId: draft.draftId,
      fallback: draft,
      organizationId,
      userId,
    });
    if (!card) {
      removed.add(index);
      continue;
    }
    const item = items[index] as Extract<ChatItem, { kind: "draft" }>;
    item.card =
      lastIndex.get(draft.draftId) === index
        ? card
        : { ...card, status: "superseded" };
  }
  for (const { index, resolve } of cards) {
    const item = await resolve();
    if (item) items[index] = item;
    else removed.add(index);
  }
  return items.filter((_, index) => !removed.has(index));
}
