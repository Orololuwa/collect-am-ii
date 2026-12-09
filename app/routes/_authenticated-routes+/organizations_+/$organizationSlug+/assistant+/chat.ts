import { data } from "react-router";
import { z } from "zod";

import type { Route } from "./+types/chat";
import type { AssistantEvent } from "~/features/assistant/assistant-agent.server";
import { runAssistantTurn } from "~/features/assistant/assistant-agent.server";
import {
  countMessagesToday,
  createConversation,
  dailyMessageLimit,
  retrieveConversation,
} from "~/features/assistant/assistant-conversations.server";
import { isAssistantConfigured } from "~/features/assistant/assistant-model.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";

z.config({ jitless: true });

export const MAX_MESSAGE_LENGTH = 4000;

const chatRequestSchema = z.object({
  context: z
    .object({
      id: z.string().min(1).max(64),
      type: z.enum(["deal", "customer", "template", "workflow", "booking"]),
    })
    .nullable()
    .optional(),
  conversationId: z.string().min(1).max(64).optional(),
  message: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
});

function serverSentEvent(event: AssistantEvent) {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

/**
 * Sends the member's message to the assistant and streams the reply back as
 * server-sent events: text as it's written, tool activity, and draft cards.
 */
export async function action({ request, context }: Route.ActionArgs) {
  const { organization, user, headers } = context.get(
    organizationMembershipContext,
  );
  if (!isAssistantConfigured()) {
    return data({ error: "notConfigured" }, { headers, status: 503 });
  }

  let body: z.infer<typeof chatRequestSchema>;
  try {
    body = chatRequestSchema.parse(await request.json());
  } catch {
    return data({ error: "invalidRequest" }, { headers, status: 400 });
  }

  const limit = dailyMessageLimit();
  if ((await countMessagesToday(organization.id)) >= limit) {
    return data({ error: "dailyLimit", limit }, { headers, status: 429 });
  }

  const owner = { organizationId: organization.id, userId: user.id };
  const conversation = body.conversationId
    ? await retrieveConversation({ ...owner, id: body.conversationId })
    : await createConversation({ ...owner, title: body.message });
  if (!conversation) {
    return data({ error: "conversationNotFound" }, { headers, status: 404 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: AssistantEvent) => {
        try {
          controller.enqueue(encoder.encode(serverSentEvent(event)));
        } catch {
          // The browser went away; the turn still finishes and is saved.
        }
      };
      emit({
        id: conversation.id,
        title: conversation.title,
        type: "conversation",
      });
      try {
        await runAssistantTurn({
          conversationId: conversation.id,
          emit,
          organization,
          pageContext: body.context ?? null,
          signal: request.signal,
          text: body.message,
          user,
        });
      } catch (error) {
        console.error("Assistant turn failed:", error);
        emit({ code: "unavailable", type: "error" });
      }
      emit({ type: "done" });
      try {
        controller.close();
      } catch {
        // Already closed by a disconnect.
      }
    },
  });

  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", "text/event-stream; charset=utf-8");
  // `no-transform` keeps compression from buffering the stream; the last
  // header does the same for proxies.
  responseHeaders.set("Cache-Control", "no-cache, no-transform");
  responseHeaders.set("X-Accel-Buffering", "no");
  return new Response(stream, { headers: responseHeaders });
}
