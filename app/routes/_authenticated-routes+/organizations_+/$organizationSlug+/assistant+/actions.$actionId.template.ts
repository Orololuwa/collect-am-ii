import { data } from "react-router";

import type { Route } from "./+types/actions.$actionId.template";
import { changeDraftTemplate } from "~/features/assistant/assistant-actions.server";
import { buildDraftCard } from "~/features/assistant/assistant-conversations.server";
import { AssistantToolError } from "~/features/assistant/assistant-tool";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";

/** The template picker on an assistant draft card. */
export async function action({ request, params, context }: Route.ActionArgs) {
  const { organization, user, headers } = context.get(
    organizationMembershipContext,
  );
  const form = await request.formData();
  const templateId = String(form.get("templateId") ?? "");
  if (!templateId) {
    return data(
      { error: "templateIdRequired", ok: false as const },
      { headers, status: 400 },
    );
  }
  const owner = { organizationId: organization.id, userId: user.id };
  try {
    await changeDraftTemplate({
      ...owner,
      draftId: params.actionId,
      templateId,
    });
  } catch (error) {
    if (error instanceof AssistantToolError) {
      return data(
        { error: error.code, ok: false as const },
        { headers, status: 409 },
      );
    }
    throw error;
  }
  const card = await buildDraftCard({ ...owner, draftId: params.actionId });
  return data({ card, ok: true as const }, { headers });
}
