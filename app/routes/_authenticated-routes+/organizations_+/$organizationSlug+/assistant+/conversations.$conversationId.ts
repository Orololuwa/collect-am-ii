import { data } from "react-router";

import type { Route } from "./+types/conversations.$conversationId";
import {
  buildChatItems,
  retrieveConversation,
} from "~/features/assistant/assistant-conversations.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { notFound } from "~/utils/http-responses.server";

/** One conversation as chat items, with its drafts brought up to date. */
export async function loader({ params, context }: Route.LoaderArgs) {
  const { organization, user, headers } = context.get(
    organizationMembershipContext,
  );
  const owner = { organizationId: organization.id, userId: user.id };
  const conversation = await retrieveConversation({
    ...owner,
    id: params.conversationId,
  });
  if (!conversation) {
    throw notFound();
  }
  const items = await buildChatItems({
    ...owner,
    conversationId: conversation.id,
  });
  return data(
    { conversation: { id: conversation.id, title: conversation.title }, items },
    { headers },
  );
}
