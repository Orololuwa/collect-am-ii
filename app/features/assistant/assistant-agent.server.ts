import type { DocumentDraftResult } from "./assistant-actions.server";
import { buildActionCard } from "./assistant-actions.server";
import {
  appendMessage,
  buildDraftCard,
  loadHistory,
  recordUsage,
  takeConversationNotes,
} from "./assistant-conversations.server";
import type {
  AssistantContentBlock,
  AssistantReply,
} from "./assistant-model.server";
import {
  isAbortError,
  isApiError,
  streamAssistantReply,
} from "./assistant-model.server";
import { describePageContext, systemPrompt } from "./assistant-prompt.server";
import { buildSetupCard } from "./assistant-setup.server";
import {
  assistantToolDefinitions,
  runAssistantTool,
} from "./assistant-tools.server";
import type {
  AssistantEvent,
  DocumentCard,
  PageContext,
} from "./assistant-types";
import { DRAFT_TOOL_NAMES } from "./assistant-types";

/** Model calls per message before the assistant stops and says so. */
export const MAX_ROUNDS = 8;

export type { AssistantEvent } from "./assistant-types";

const DRAFT_TOOLS = DRAFT_TOOL_NAMES;
const ACTION_TOOLS = new Set(["record_payment", "resend_document"]);
const SETUP_TOOLS = new Set([
  "set_default_template",
  "create_workflow",
  "update_letterhead",
]);

/** Retries for a reply whose tool input couldn't be parsed or was cut off. */
const MAX_STREAM_RETRIES = 2;

async function replyWithRetry(
  request: Parameters<typeof streamAssistantReply>[0],
  options: Parameters<typeof streamAssistantReply>[1],
): Promise<AssistantReply> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await streamAssistantReply(request, options);
    } catch (error) {
      // API errors and aborts are final; a dropped connection or tool input
      // that couldn't be parsed is worth another go.
      if (
        isApiError(error) ||
        isAbortError(error) ||
        attempt >= MAX_STREAM_RETRIES
      ) {
        throw error;
      }
    }
  }
}

function toolResultContent(
  result: Awaited<ReturnType<typeof runAssistantTool>>,
) {
  return JSON.stringify(result.ok ? result.data : { error: result.error });
}

/**
 * Runs one member message: adds it to the conversation, then calls Claude and
 * the tools it asks for until it answers, saving every step. Nothing is sent
 * to customers here; drafts wait for the member's Send.
 */
export async function runAssistantTurn({
  conversationId,
  organization,
  user,
  text,
  pageContext,
  signal,
  emit,
}: {
  conversationId: string;
  organization: { id: string; name: string };
  user: { id: string; name: string };
  text: string;
  pageContext?: PageContext | null;
  signal?: AbortSignal;
  emit: (event: AssistantEvent) => void;
}) {
  const context = {
    conversationId,
    organizationId: organization.id,
    userId: user.id,
  };

  const [notes, pageNote] = await Promise.all([
    takeConversationNotes(conversationId),
    pageContext ? describePageContext(pageContext, organization.id) : null,
  ]);
  const userContent: AssistantContentBlock[] = [
    ...[...notes, ...(pageNote ? [pageNote] : [])].map((note) => ({
      text: note,
      type: "text" as const,
    })),
    { text, type: "text" },
  ];
  await appendMessage({
    content: userContent,
    conversationId,
    role: "user",
    text,
  });

  const system = systemPrompt({
    memberName: user.name,
    organizationName: organization.name,
    today: new Date(),
  });
  const tools = assistantToolDefinitions();

  for (let round = 0; round < MAX_ROUNDS; round++) {
    let reply: AssistantReply;
    try {
      reply = await replyWithRetry(
        { messages: await loadHistory(conversationId), system, tools },
        { onText: (delta) => emit({ text: delta, type: "text" }), signal },
      );
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) return;
      console.error("Assistant reply failed:", error);
      emit({ code: "unavailable", type: "error" });
      return;
    }

    await recordUsage({ ...context, model: reply.model, usage: reply.usage });
    await appendMessage({
      content: reply.content as AssistantContentBlock[],
      conversationId,
      role: "assistant",
    });

    if (reply.stop_reason === "refusal") {
      emit({ code: "refused", type: "error" });
      return;
    }
    const toolUses = reply.content.filter((block) => block.type === "tool_use");
    if (toolUses.length === 0) return;
    if (reply.stop_reason === "max_tokens") {
      // A cut-off tool input can still look valid; don't run it.
      emit({ code: "unavailable", type: "error" });
      return;
    }

    const results: AssistantContentBlock[] = [];
    for (const toolUse of toolUses) {
      emit({
        id: toolUse.id,
        name: toolUse.name,
        status: "running",
        type: "tool",
      });
      let result: Awaited<ReturnType<typeof runAssistantTool>>;
      try {
        result = await runAssistantTool(toolUse.name, toolUse.input, context);
      } catch (error) {
        console.error(`Assistant tool ${toolUse.name} failed:`, error);
        result = {
          error: {
            code: "internal",
            message:
              "Something went wrong running this tool. Tell the member and suggest trying again.",
          },
          ok: false,
        };
      }
      emit({
        id: toolUse.id,
        name: toolUse.name,
        status: result.ok ? "done" : "failed",
        type: "tool",
      });
      if (result.ok && DRAFT_TOOLS.has(toolUse.name)) {
        const draft = result.data as DocumentDraftResult;
        const card = await buildDraftCard({
          draftId: draft.draftId,
          fallback: draft,
          organizationId: organization.id,
          userId: user.id,
        });
        if (card) emit({ card, id: toolUse.id, type: "draft" });
      }
      if (result.ok && ACTION_TOOLS.has(toolUse.name)) {
        const { actionId } = result.data as { actionId: string };
        const card = await buildActionCard({ ...context, actionId });
        if (card) emit({ card, id: toolUse.id, type: "action" });
      }
      if (result.ok && SETUP_TOOLS.has(toolUse.name)) {
        const { actionId } = result.data as { actionId: string };
        const card = await buildSetupCard({ ...context, actionId });
        if (card) emit({ card, id: toolUse.id, type: "setup" });
      }
      if (result.ok && toolUse.name === "share_document") {
        emit({
          card: result.data as DocumentCard,
          id: toolUse.id,
          type: "document",
        });
      }
      results.push({
        content: toolResultContent(result),
        is_error: !result.ok,
        tool_use_id: toolUse.id,
        type: "tool_result",
      });
    }
    // All results in one message, so Claude keeps calling tools in parallel.
    await appendMessage({ content: results, conversationId, role: "user" });
    if (signal?.aborted) return;
  }
  emit({ code: "tooManySteps", type: "error" });
}
