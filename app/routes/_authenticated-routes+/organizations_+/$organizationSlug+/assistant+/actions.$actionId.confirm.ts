import { data, href } from "react-router";

import type { Route } from "./+types/actions.$actionId.confirm";
import type { AssistantActionResult } from "~/features/assistant/assistant-actions.server";
import { confirmAssistantAction } from "~/features/assistant/assistant-actions.server";
import { AssistantToolError } from "~/features/assistant/assistant-tool";
import type { ConfirmRefusal } from "~/features/assistant/pending-actions.server";
import { DealTransitionError } from "~/features/deals/deal-engine.server";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";

const REFUSAL_STATUS = {
  cancelled: 409,
  changed: 409,
  expired: 410,
  inProgress: 409,
  notFound: 404,
} as const satisfies Record<ConfirmRefusal, number>;

/**
 * The confirm buttons on assistant cards: Send or Issue & download on a
 * draft, Record on a payment, Resend on a document. Runs only for the member
 * it was prepared for, and only if `payloadHash` matches what they were shown.
 * The model is never involved in this request.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  const { organization, user, headers } = context.get(
    organizationMembershipContext,
  );
  const form = await request.formData();
  const payloadHash = String(form.get("payloadHash") ?? "");
  const delivery = form.get("delivery") === "download" ? "download" : "email";
  if (!payloadHash) {
    return data(
      { error: "payloadHashRequired", ok: false as const },
      { headers, status: 400 },
    );
  }

  const i18n = getInstance(context);
  try {
    const outcome = await confirmAssistantAction({
      actionId: params.actionId,
      delivery,
      email: {
        appName: i18n.t("translation:appName"),
        replyTo: user.email,
      },
      translateWorkflow: (key) => i18n.t(key as never, { ns: "workflows" }),
      organizationId: organization.id,
      payloadHash,
      userId: user.id,
    });
    if (outcome.status === "refused") {
      return data(
        { error: outcome.reason, ok: false as const },
        { headers, status: REFUSAL_STATUS[outcome.reason] },
      );
    }
    const result = outcome.result as unknown as AssistantActionResult;
    return data(
      {
        alreadyConfirmed: outcome.alreadyConfirmed,
        dealUrl:
          "dealId" in result
            ? href("/organizations/:organizationSlug/deals/:dealId", {
                dealId: result.dealId,
                organizationSlug: params.organizationSlug,
              })
            : null,
        ok: true as const,
        ...result,
      },
      { headers },
    );
  } catch (error) {
    // E.g. the customer or workflow was archived since the draft was made.
    // The draft is still pending, so the assistant can revise it.
    if (
      error instanceof DealTransitionError ||
      error instanceof AssistantToolError
    ) {
      return data(
        { error: error.code, ok: false as const },
        { headers, status: 409 },
      );
    }
    throw error;
  }
}
