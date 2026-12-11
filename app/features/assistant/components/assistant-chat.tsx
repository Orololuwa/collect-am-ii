import {
  AlertCircleIcon,
  ArrowUpIcon,
  CheckIcon,
  Loader2Icon,
  SquareIcon,
  XIcon,
} from "lucide-react";
import type { KeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { PageContext, ToolStatus } from "../assistant-types";
import { ActionCard } from "./action-card";
import { DocumentCard } from "./document-card";
import { DraftCard } from "./draft-card";
import { SetupCard } from "./setup-card";
import type { ChatEntry } from "./use-assistant-chat";
import { useAssistantChat } from "./use-assistant-chat";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { cn } from "~/lib/utils";

const MAX_MESSAGE_LENGTH = 4000;

const KNOWN_TOOLS = [
  "create_customer",
  "create_product",
  "draft_document",
  "draft_from_booking",
  "create_template",
  "create_terms",
  "get_booking_request",
  "get_letterhead",
  "create_workflow",
  "find_customers",
  "get_deal",
  "list_booking_requests",
  "list_deals",
  "list_documents",
  "list_template_designs",
  "list_templates",
  "list_terms",
  "list_workflow_samples",
  "list_workflows",
  "read_document",
  "read_logo_colors",
  "record_payment",
  "resend_document",
  "revise_draft",
  "search_documents",
  "search_products",
  "set_default_template",
  "share_document",
  "update_customer",
  "update_letterhead",
] as const;
type KnownTool = (typeof KNOWN_TOOLS)[number];

function isKnownTool(name: string): name is KnownTool {
  return (KNOWN_TOOLS as readonly string[]).includes(name);
}

function ToolLine({ name, status }: { name: string; status: ToolStatus }) {
  const { t } = useTranslation("assistant", { keyPrefix: "tools" });
  const label = isKnownTool(name) ? t(name) : t("unknown");
  return (
    <p className="text-muted-foreground flex items-center gap-2 text-xs">
      {status === "running" && (
        <Loader2Icon aria-hidden="true" className="size-3.5 animate-spin" />
      )}
      {status === "done" && (
        <CheckIcon aria-hidden="true" className="size-3.5" />
      )}
      {status === "failed" && <XIcon aria-hidden="true" className="size-3.5" />}
      {status === "failed" ? t("failed", { label }) : label}
    </p>
  );
}

function ErrorLine({ code, limit }: Extract<ChatEntry, { kind: "error" }>) {
  const { t } = useTranslation("assistant", { keyPrefix: "errors" });
  return (
    <p className="text-destructive flex items-start gap-2 text-sm" role="alert">
      <AlertCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {code === "dailyLimit" ? t("dailyLimit", { limit }) : t(code)}
    </p>
  );
}

function EmptyState({
  pageContext,
  onPick,
}: {
  pageContext?: PageContext | null;
  onPick: (text: string) => void;
}) {
  const { t } = useTranslation("assistant", { keyPrefix: "empty" });
  const suggestions = [
    ...(pageContext ? [t(`contextSuggestions.${pageContext.type}`)] : []),
    t("suggestions.invoice"),
    t("suggestions.owing"),
    t("suggestions.quote"),
    t("suggestions.documents"),
    t("suggestions.templates"),
    t("suggestions.workflows"),
  ];
  return (
    <div className="flex flex-col gap-4 py-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{t("title")}</h2>
        <p className="text-muted-foreground text-sm">{t("body")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {suggestions.map((suggestion) => (
          <Button
            key={suggestion}
            onClick={() => onPick(suggestion)}
            size="sm"
            type="button"
            variant="outline"
          >
            {suggestion}
          </Button>
        ))}
      </div>
    </div>
  );
}

/**
 * The conversation and the message box. Used by the side panel and the full
 * assistant page.
 */
export function AssistantChat({
  organizationSlug,
  conversationId,
  pageContext,
  initialMessage,
  onConversationStarted,
  onTurnFinished,
  className,
}: {
  organizationSlug: string;
  conversationId?: string | null;
  pageContext?: PageContext | null;
  /** Typed in the message box when the chat opens, for the member to send. */
  initialMessage?: string | null;
  onConversationStarted?: (id: string) => void;
  onTurnFinished?: (conversationId: string) => void;
  className?: string;
}) {
  const { t } = useTranslation("assistant");
  const chat = useAssistantChat({
    initialConversationId: conversationId,
    onConversationStarted,
    onTurnFinished,
    organizationSlug,
    pageContext,
  });
  const [draft, setDraft] = useState(initialMessage ?? "");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // A message put in the box by a button: focus it with the cursor at the
  // end, after the panel has finished opening.
  useEffect(() => {
    if (!initialMessage) return;
    const timer = setTimeout(() => {
      const input = inputRef.current;
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    }, 150);
    return () => clearTimeout(timer);
  }, [initialMessage]);

  const lastEntry = chat.entries.at(-1);
  // Scroll along as the reply grows.
  useEffect(() => {
    if (lastEntry) endRef.current?.scrollIntoView({ block: "end" });
  }, [lastEntry]);

  const submit = (text: string) => {
    if (!text.trim() || chat.streaming) return;
    void chat.send(text);
    setDraft("");
    inputRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit(draft);
    }
  };

  const waitingForFirstWords = chat.streaming && lastEntry?.kind === "user";

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <div
        aria-busy={chat.streaming}
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
      >
        {chat.entries.length === 0 && !chat.loadingHistory && (
          <EmptyState onPick={submit} pageContext={pageContext} />
        )}
        {chat.loadingHistory && chat.entries.length === 0 && (
          <Loader2Icon
            aria-hidden="true"
            className="text-muted-foreground mx-auto size-5 animate-spin"
          />
        )}
        {chat.entries.map((entry) => {
          switch (entry.kind) {
            case "user":
              return (
                <p
                  className="bg-primary text-primary-foreground max-w-[85%] self-end rounded-lg px-3 py-2 text-sm whitespace-pre-wrap"
                  key={entry.id}
                >
                  {entry.text}
                </p>
              );
            case "assistant":
              return (
                <p
                  className="max-w-full text-sm leading-relaxed whitespace-pre-wrap"
                  key={entry.id}
                >
                  {entry.text}
                </p>
              );
            case "tool":
              return (
                <ToolLine
                  key={entry.id}
                  name={entry.name}
                  status={entry.status}
                />
              );
            case "draft":
              return (
                <DraftCard
                  card={entry.card}
                  key={entry.id}
                  onCardChange={(card) => chat.updateCard(entry.id, card)}
                  organizationSlug={organizationSlug}
                />
              );
            case "action":
              return (
                <ActionCard
                  card={entry.card}
                  key={entry.id}
                  onCardChange={(card) => chat.updateActionCard(entry.id, card)}
                  organizationSlug={organizationSlug}
                />
              );
            case "document":
              return (
                <DocumentCard
                  card={entry.card}
                  key={entry.id}
                  organizationSlug={organizationSlug}
                />
              );
            case "setup":
              return (
                <SetupCard
                  card={entry.card}
                  key={entry.id}
                  onCardChange={(card) => chat.updateSetupCard(entry.id, card)}
                  organizationSlug={organizationSlug}
                />
              );
            case "error":
              return <ErrorLine key={entry.id} {...entry} />;
          }
          return null;
        })}
        {waitingForFirstWords && (
          <p className="text-muted-foreground flex items-center gap-2 text-xs">
            <Loader2Icon aria-hidden="true" className="size-3.5 animate-spin" />
            {t("thinking")}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="border-t p-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit(draft);
        }}
      >
        <div className="bg-background focus-within:ring-ring/50 flex items-end gap-2 rounded-lg border p-2 focus-within:ring-[3px]">
          <label className="sr-only" htmlFor="assistant-message">
            {t("composer.label")}
          </label>
          <Textarea
            className="max-h-40 min-h-10 resize-none border-0 p-1 shadow-none focus-visible:ring-0"
            id="assistant-message"
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t("composer.placeholder")}
            ref={inputRef}
            rows={1}
            value={draft}
          />
          {chat.streaming ? (
            <Button
              aria-label={t("composer.stop")}
              onClick={chat.stop}
              size="icon"
              type="button"
              variant="outline"
            >
              <SquareIcon aria-hidden="true" />
            </Button>
          ) : (
            <Button
              aria-label={t("composer.send")}
              disabled={!draft.trim()}
              size="icon"
              type="submit"
            >
              <ArrowUpIcon aria-hidden="true" />
            </Button>
          )}
        </div>
        <p className="text-muted-foreground mt-1.5 hidden text-xs sm:block">
          {t("composer.hint")}
        </p>
      </form>
    </div>
  );
}
