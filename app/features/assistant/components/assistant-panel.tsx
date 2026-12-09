import { MessageSquarePlusIcon, SparklesIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { href, Link, useParams } from "react-router";

import type { PageContext } from "../assistant-types";
import type { AskAssistantDetail } from "./ask-assistant";
import { ASK_ASSISTANT_EVENT } from "./ask-assistant";
import { AssistantChat } from "./assistant-chat";
import { Button } from "~/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";

function storageKey(organizationSlug: string) {
  return `assistant:conversation:${organizationSlug}`;
}

function readStored(organizationSlug: string) {
  try {
    return window.localStorage.getItem(storageKey(organizationSlug));
  } catch {
    return null;
  }
}

function writeStored(organizationSlug: string, id: string | null) {
  try {
    if (id) window.localStorage.setItem(storageKey(organizationSlug), id);
    else window.localStorage.removeItem(storageKey(organizationSlug));
  } catch {
    // Storage is off (private window); the panel just starts fresh.
  }
}

/** What the member has open, from the current route's params. */
export function usePageContext(): PageContext | null {
  const { bookingId, dealId, customerId, templateId, workflowId } = useParams();
  if (bookingId) return { id: bookingId, type: "booking" };
  if (dealId) return { id: dealId, type: "deal" };
  if (customerId) return { id: customerId, type: "customer" };
  if (templateId) return { id: templateId, type: "template" };
  if (workflowId) return { id: workflowId, type: "workflow" };
  return null;
}

/**
 * The "Ask CollectAm" button in the top bar and the chat it opens over the
 * current page. ⌘K / Ctrl+K toggles it. Remembers the last chat per
 * organization in this browser.
 */
export function AssistantPanel({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  const { t } = useTranslation("assistant");
  const pageContext = usePageContext();
  const [open, setOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  // Changing it starts a fresh chat component; a new conversation id from
  // the server doesn't, so a streaming reply isn't cut off.
  const [chatKey, setChatKey] = useState(0);
  // A message a button on the page asked the panel to send in a new chat.
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);

  useEffect(() => {
    setConversationId(readStored(organizationSlug));
    setChatKey((key) => key + 1);
  }, [organizationSlug]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onAsk = (event: Event) => {
      const { message } = (event as CustomEvent<AskAssistantDetail>).detail;
      setConversationId(null);
      writeStored(organizationSlug, null);
      setPendingMessage(message);
      setChatKey((key) => key + 1);
      setOpen(true);
    };
    window.addEventListener(ASK_ASSISTANT_EVENT, onAsk);
    return () => window.removeEventListener(ASK_ASSISTANT_EVENT, onAsk);
  }, [organizationSlug]);

  const onConversationStarted = useCallback(
    (id: string) => {
      setConversationId(id);
      writeStored(organizationSlug, id);
    },
    [organizationSlug],
  );

  const startNewChat = () => {
    setPendingMessage(null);
    setConversationId(null);
    writeStored(organizationSlug, null);
    setChatKey((key) => key + 1);
  };

  return (
    <>
      <Button
        aria-keyshortcuts="Meta+K Control+K"
        onClick={() => setOpen(true)}
        size="sm"
        type="button"
        variant="outline"
      >
        <SparklesIcon aria-hidden="true" />
        <span className="hidden sm:inline">{t("open")}</span>
        <kbd className="text-muted-foreground hidden font-mono text-[10px] lg:inline">
          ⌘K
        </kbd>
      </Button>

      <Sheet onOpenChange={setOpen} open={open}>
        <SheetContent
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
          side="right"
        >
          <SheetHeader className="border-b pr-12">
            <SheetTitle>{t("panelTitle")}</SheetTitle>
            <SheetDescription>{t("panelDescription")}</SheetDescription>
            <div className="flex gap-2 pt-1">
              <Button
                onClick={startNewChat}
                size="sm"
                type="button"
                variant="outline"
              >
                <MessageSquarePlusIcon aria-hidden="true" />
                {t("newChat")}
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link
                  onClick={() => setOpen(false)}
                  to={href("/organizations/:organizationSlug/assistant", {
                    organizationSlug,
                  })}
                >
                  {t("allChats")}
                </Link>
              </Button>
            </div>
          </SheetHeader>
          <AssistantChat
            conversationId={conversationId}
            initialMessage={pendingMessage}
            key={chatKey}
            onConversationStarted={onConversationStarted}
            organizationSlug={organizationSlug}
            pageContext={pageContext}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
