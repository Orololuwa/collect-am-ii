import { useCallback } from "react";
import { data, href, useNavigate } from "react-router";

import type { Route } from "./+types/_index";
import { listConversations } from "~/features/assistant/assistant-conversations.server";
import { AssistantWorkspace } from "~/features/assistant/components/assistant-workspace";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { getPageTitle } from "~/utils/get-page-title.server";

export async function loader({ params, context }: Route.LoaderArgs) {
  const { organization, user, headers } = context.get(
    organizationMembershipContext,
  );
  const i18n = getInstance(context);
  const conversations = await listConversations({
    organizationId: organization.id,
    userId: user.id,
  });
  return data(
    {
      breadcrumb: {
        title: i18n.t("assistant:breadcrumb"),
        to: href("/organizations/:organizationSlug/assistant", {
          organizationSlug: params.organizationSlug,
        }),
      },
      conversations: conversations.map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        updatedAt: conversation.updatedAt.toISOString(),
      })),
      pageTitle: getPageTitle(i18n.t.bind(i18n), "assistant:pageTitle"),
    },
    { headers },
  );
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

export default function AssistantRoute({
  loaderData,
  params,
}: Route.ComponentProps) {
  const navigate = useNavigate();
  // Open the new chat at its own address once its first reply is done.
  const onTurnFinished = useCallback(
    (conversationId: string) =>
      navigate(
        href("/organizations/:organizationSlug/assistant/:conversationId", {
          conversationId,
          organizationSlug: params.organizationSlug,
        }),
        { replace: true },
      ),
    [navigate, params.organizationSlug],
  );
  return (
    <AssistantWorkspace
      conversationId={null}
      conversations={loaderData.conversations}
      onTurnFinished={onTurnFinished}
      organizationSlug={params.organizationSlug}
    />
  );
}
