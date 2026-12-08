import { data } from "react-router";

import type { Route } from "./+types/conversations";
import { listConversations } from "~/features/assistant/assistant-conversations.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";

/** The member's recent conversations, newest first. */
export async function loader({ context }: Route.LoaderArgs) {
  const { organization, user, headers } = context.get(
    organizationMembershipContext,
  );
  const conversations = await listConversations({
    organizationId: organization.id,
    userId: user.id,
  });
  return data(
    {
      conversations: conversations.map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        updatedAt: conversation.updatedAt.toISOString(),
      })),
    },
    { headers },
  );
}
