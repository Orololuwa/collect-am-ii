import { useCallback } from "react";
import { data, href, useRevalidator } from "react-router";

import type { Route } from "./+types/$conversationId";
import {
  listConversations,
  retrieveConversation,
} from "~/features/assistant/assistant-conversations.server";
import { AssistantWorkspace } from "~/features/assistant/components/assistant-workspace";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { getPageTitle } from "~/utils/get-page-title.server";
import { notFound } from "~/utils/http-responses.server";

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
  const i18n = getInstance(context);
  const conversations = await listConversations(owner);
  return data(
    {
      breadcrumb: {
        title: i18n.t("assistant:breadcrumb"),
        to: href("/organizations/:organizationSlug/assistant", {
          organizationSlug: params.organizationSlug,
        }),
      },
      conversationId: conversation.id,
      conversations: conversations.map((entry) => ({
        id: entry.id,
        title: entry.title,
        updatedAt: entry.updatedAt.toISOString(),
      })),
      pageTitle: getPageTitle(i18n.t.bind(i18n), "assistant:pageTitle"),
    },
    { headers },
  );
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

export default function AssistantConversationRoute({
  loaderData,
  params,
}: Route.ComponentProps) {
  const { revalidate } = useRevalidator();
  // Keep the list's order and titles current.
  const onTurnFinished = useCallback(() => void revalidate(), [revalidate]);
  return (
    <AssistantWorkspace
      conversationId={loaderData.conversationId}
      conversations={loaderData.conversations}
      onTurnFinished={onTurnFinished}
      organizationSlug={params.organizationSlug}
    />
  );
}
