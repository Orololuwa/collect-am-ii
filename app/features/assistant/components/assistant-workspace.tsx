import { MessageSquarePlusIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { href, Link, NavLink } from "react-router";

import { AssistantChat } from "./assistant-chat";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

export type ConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

/** The full assistant page: past chats on the side, one chat open. */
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
  const { t, i18n } = useTranslation("assistant");
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
  });

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 gap-6 px-4 py-6 lg:px-6">
      <nav
        aria-label={t("history.title")}
        className="hidden w-64 shrink-0 flex-col gap-3 md:flex"
      >
        <Button asChild variant="outline">
          <Link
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
          <ul className="flex flex-col gap-0.5 overflow-y-auto">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <NavLink
                  className={({ isActive }) =>
                    cn(
                      "hover:bg-accent flex flex-col rounded-md px-2 py-1.5 text-sm",
                      isActive && "bg-accent",
                    )
                  }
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
      </nav>

      <section className="bg-card flex min-h-[32rem] min-w-0 flex-1 flex-col rounded-xl border">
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
