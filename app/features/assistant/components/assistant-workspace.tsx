import { MenuIcon, MessageSquarePlusIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { href, Link, NavLink } from "react-router";

import { AssistantChat } from "./assistant-chat";
import { BusinessDocuments } from "./business-documents";
import { Button } from "~/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";
import { cn } from "~/lib/utils";

export type ConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

/**
 * New chat, past chats and business documents. Beside the chat on wider
 * screens, and in a drawer on phones.
 */
function WorkspaceNavigation({
  organizationSlug,
  conversations,
  onNavigate,
}: {
  organizationSlug: string;
  conversations: ConversationSummary[];
  /** Called when a link is followed, so the phone drawer can close. */
  onNavigate?: () => void;
}) {
  const { t, i18n } = useTranslation("assistant");
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
  });

  return (
    <div className="flex flex-col gap-3">
      <Button asChild variant="outline">
        <Link
          onClick={onNavigate}
          to={href("/organizations/:organizationSlug/assistant", {
            organizationSlug,
          })}
        >
          <MessageSquarePlusIcon aria-hidden="true" />
          {t("newChat")}
        </Link>
      </Button>
      <h2 className="text-muted-foreground px-2 text-xs font-medium uppercase tracking-wide">
        {t("history.title")}
      </h2>
      {conversations.length === 0 ? (
        <p className="text-muted-foreground px-2 text-sm">
          {t("history.empty")}
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <NavLink
                className={({ isActive }) =>
                  cn(
                    "hover:bg-accent flex min-h-11 flex-col justify-center rounded-md px-2 py-1.5 text-sm",
                    isActive && "bg-accent",
                  )
                }
                onClick={onNavigate}
                to={href(
                  "/organizations/:organizationSlug/assistant/:conversationId",
                  { conversationId: conversation.id, organizationSlug },
                )}
              >
                <span className="truncate">
                  {conversation.title || t("history.untitled")}
                </span>
                <span className="text-muted-foreground text-xs">
                  {dateFormat.format(new Date(conversation.updatedAt))}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 border-t pt-4">
        <BusinessDocuments organizationSlug={organizationSlug} />
      </div>
    </div>
  );
}

/**
 * The full assistant page: past chats beside the open chat, or behind a
 * Chats button on phones, where the chat fills the screen.
 */
export function AssistantWorkspace({
  organizationSlug,
  conversations,
  conversationId,
  onConversationStarted,
  onTurnFinished,
}: {
  organizationSlug: string;
  conversations: ConversationSummary[];
  conversationId: string | null;
  onConversationStarted?: (id: string) => void;
  onTurnFinished?: (id: string) => void;
}) {
  const { t } = useTranslation("assistant");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const current = conversations.find(
    (conversation) => conversation.id === conversationId,
  );

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 gap-6 px-2 py-2 sm:px-4 sm:py-6 lg:px-6">
      <nav
        aria-label={t("history.title")}
        className="hidden w-64 shrink-0 overflow-y-auto md:block md:max-h-[calc(100dvh-var(--header-height,3rem)-4rem)]"
      >
        <WorkspaceNavigation
          conversations={conversations}
          organizationSlug={organizationSlug}
        />
      </nav>

      {/* The chat fills the screen and scrolls inside itself, so the chats
          beside it never scroll away. */}
      <section className="bg-card flex h-[calc(100dvh-var(--header-height,3.5rem)-1rem)] min-w-0 flex-1 flex-col rounded-xl border md:h-[calc(100dvh-var(--header-height,3rem)-4rem)] md:min-h-[28rem]">
        <div className="flex items-center gap-1 border-b px-2 py-1.5 md:hidden">
          <Sheet onOpenChange={setDrawerOpen} open={drawerOpen}>
            <Button
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
              size="sm"
              type="button"
              variant="ghost"
            >
              <MenuIcon aria-hidden="true" />
              {t("history.title")}
            </Button>
            <SheetContent
              className="flex w-[85vw] max-w-sm flex-col gap-0 p-0"
              side="left"
            >
              <SheetHeader className="border-b pr-12">
                <SheetTitle>{t("history.title")}</SheetTitle>
                <SheetDescription className="sr-only">
                  {t("history.drawerDescription")}
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <WorkspaceNavigation
                  conversations={conversations}
                  onNavigate={() => setDrawerOpen(false)}
                  organizationSlug={organizationSlug}
                />
              </div>
            </SheetContent>
          </Sheet>
          <p className="min-w-0 flex-1 truncate px-1 text-sm font-medium">
            {current ? current.title || t("history.untitled") : t("newChat")}
          </p>
          <Button asChild size="icon" variant="ghost">
            <Link
              aria-label={t("newChat")}
              to={href("/organizations/:organizationSlug/assistant", {
                organizationSlug,
              })}
            >
              <MessageSquarePlusIcon aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <AssistantChat
          conversationId={conversationId}
          key={conversationId ?? "new"}
          onConversationStarted={onConversationStarted}
          onTurnFinished={onTurnFinished}
          organizationSlug={organizationSlug}
        />
      </section>
    </div>
  );
}
