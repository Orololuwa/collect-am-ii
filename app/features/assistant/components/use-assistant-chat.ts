import { useCallback, useEffect, useRef, useState } from "react";
import { href, useFetcher } from "react-router";

import type {
  ActionCard,
  AssistantEvent,
  ChatItem,
  DraftCard,
  PageContext,
  SetupCard,
} from "../assistant-types";

/** Errors that end a turn early, shown as a line in the chat. */
export type ChatErrorCode =
  | "refused"
  | "tooManySteps"
  | "unavailable"
  | "dailyLimit"
  | "notConfigured"
  | "conversationNotFound"
  | "generic";

export type ChatEntry =
  | ChatItem
  | { kind: "error"; id: string; code: ChatErrorCode; limit?: number };

type HistoryData = {
  conversation: { id: string; title: string };
  items: ChatItem[];
};

let localId = 0;
function nextId(prefix: string) {
  localId += 1;
  return `${prefix}-${localId}`;
}

/** Splits a server-sent event stream into events as chunks arrive. */
async function readEvents(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: AssistantEvent) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      const chunk = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const dataLine = chunk
        .split("\n")
        .find((line) => line.startsWith("data: "));
      if (dataLine) {
        onEvent(JSON.parse(dataLine.slice(6)) as AssistantEvent);
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}

function withCard(entries: ChatEntry[], id: string, card: DraftCard) {
  // A newer card for the same draft makes the older ones stale.
  const marked = entries.map((entry) =>
    entry.kind === "draft" &&
    entry.card.draftId === card.draftId &&
    entry.id !== id
      ? { ...entry, card: { ...entry.card, status: "superseded" as const } }
      : entry,
  );
  return marked.some((entry) => entry.id === id)
    ? marked.map((entry) =>
        entry.id === id && entry.kind === "draft" ? { ...entry, card } : entry,
      )
    : [...marked, { card, id, kind: "draft" as const }];
}

/**
 * The state of one chat: its entries, whether a reply is streaming, and how
 * to send a message. Loads the conversation's history when given one.
 */
export function useAssistantChat({
  organizationSlug,
  initialConversationId,
  pageContext,
  onConversationStarted,
  onTurnFinished,
}: {
  organizationSlug: string;
  initialConversationId?: string | null;
  pageContext?: PageContext | null;
  onConversationStarted?: (id: string) => void;
  onTurnFinished?: (conversationId: string) => void;
}) {
  const [conversationId, setConversationId] = useState(
    initialConversationId ?? null,
  );
  const conversationRef = useRef(conversationId);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const history = useFetcher<HistoryData>();

  // Only the conversation this chat opened with is loaded: one it starts
  // itself is already on screen, and loading it mid-reply would replace the
  // streamed entries with a half-finished copy.
  const [openedWith] = useState(initialConversationId ?? null);
  const historyUrl = openedWith
    ? href(
        "/organizations/:organizationSlug/assistant/conversations/:conversationId",
        {
          conversationId: openedWith,
          organizationSlug,
        },
      )
    : null;
  const { load } = history;
  useEffect(() => {
    if (historyUrl) void load(historyUrl);
  }, [historyUrl, load]);
  useEffect(() => {
    if (history.data?.items) setEntries(history.data.items);
  }, [history.data]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const handleEvent = useCallback(
    (event: AssistantEvent) => {
      switch (event.type) {
        case "conversation":
          // Tell the parent outside a state updater: those run during render.
          if (conversationRef.current !== event.id) {
            conversationRef.current = event.id;
            setConversationId(event.id);
            onConversationStarted?.(event.id);
          }
          return;
        case "text":
          setEntries((current) => {
            const last = current.at(-1);
            if (last?.kind === "assistant") {
              return [
                ...current.slice(0, -1),
                { ...last, text: last.text + event.text },
              ];
            }
            return [
              ...current,
              { id: nextId("assistant"), kind: "assistant", text: event.text },
            ];
          });
          return;
        case "tool":
          setEntries((current) =>
            current.some((entry) => entry.id === event.id)
              ? current.map((entry) =>
                  entry.id === event.id && entry.kind === "tool"
                    ? { ...entry, status: event.status }
                    : entry,
                )
              : [
                  ...current,
                  {
                    id: event.id,
                    kind: "tool",
                    name: event.name,
                    status: event.status,
                  },
                ],
          );
          return;
        case "draft":
          setEntries((current) =>
            withCard(current, `draft-${event.id}`, event.card),
          );
          return;
        case "action":
          setEntries((current) => [
            ...current,
            { card: event.card, id: `action-${event.id}`, kind: "action" },
          ]);
          return;
        case "document":
          setEntries((current) => [
            ...current,
            { card: event.card, id: `document-${event.id}`, kind: "document" },
          ]);
          return;
        case "setup":
          setEntries((current) => [
            ...current,
            { card: event.card, id: `setup-${event.id}`, kind: "setup" },
          ]);
          return;
        case "error":
          setEntries((current) => [
            ...current,
            { code: event.code, id: nextId("error"), kind: "error" },
          ]);
          return;
        case "done":
          return;
      }
    },
    [onConversationStarted],
  );

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || streaming) return;
      setEntries((current) => [
        ...current,
        { id: nextId("user"), kind: "user", text: message },
      ]);
      setStreaming(true);
      const controller = new AbortController();
      abortRef.current = controller;
      let finishedConversation = conversationId;
      try {
        const response = await fetch(
          href("/organizations/:organizationSlug/assistant/chat", {
            organizationSlug,
          }),
          {
            body: JSON.stringify({
              context: pageContext ?? null,
              conversationId: conversationId ?? undefined,
              message,
            }),
            headers: { "Content-Type": "application/json" },
            method: "POST",
            signal: controller.signal,
          },
        );
        if (!response.ok || !response.body) {
          const body = (await response.json().catch(() => null)) as {
            error?: ChatErrorCode;
            limit?: number;
          } | null;
          setEntries((current) => [
            ...current,
            {
              code: body?.error ?? "generic",
              id: nextId("error"),
              kind: "error",
              limit: body?.limit,
            },
          ]);
          return;
        }
        await readEvents(response.body, (event) => {
          if (event.type === "conversation") finishedConversation = event.id;
          handleEvent(event);
        });
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Assistant chat failed:", error);
          setEntries((current) => [
            ...current,
            { code: "generic", id: nextId("error"), kind: "error" },
          ]);
        }
      } finally {
        setStreaming(false);
        abortRef.current = null;
        if (finishedConversation) onTurnFinished?.(finishedConversation);
      }
    },
    [
      conversationId,
      handleEvent,
      onTurnFinished,
      organizationSlug,
      pageContext,
      streaming,
    ],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const updateCard = useCallback((entryId: string, card: DraftCard) => {
    setEntries((current) => withCard(current, entryId, card));
  }, []);

  const updateActionCard = useCallback((entryId: string, card: ActionCard) => {
    setEntries((current) =>
      current.map((entry) =>
        entry.id === entryId && entry.kind === "action"
          ? { ...entry, card }
          : entry,
      ),
    );
  }, []);

  const updateSetupCard = useCallback((entryId: string, card: SetupCard) => {
    setEntries((current) =>
      current.map((entry) =>
        entry.id === entryId && entry.kind === "setup"
          ? { ...entry, card }
          : entry,
      ),
    );
  }, []);

  return {
    conversationId,
    entries,
    loadingHistory: history.state === "loading",
    send,
    stop,
    streaming,
    updateActionCard,
    updateCard,
    updateSetupCard,
  };
}
