import { data } from "react-router";

import type { Route } from "./+types/actions.$actionId.cancel";
import { cancelAssistantDraft } from "~/features/assistant/assistant-actions.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";

/** The Cancel button on an assistant draft card. */
export async function action({ params, context }: Route.ActionArgs) {
  const { organization, user, headers } = context.get(
    organizationMembershipContext,
  );
  const cancelled = await cancelAssistantDraft({
    draftId: params.actionId,
    organizationId: organization.id,
    userId: user.id,
  });
  return cancelled
    ? data({ ok: true as const }, { headers })
    : data(
        { error: "notPending", ok: false as const },
        { headers, status: 409 },
      );
}
