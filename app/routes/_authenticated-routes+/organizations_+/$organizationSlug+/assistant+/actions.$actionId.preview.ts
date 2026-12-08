import type { Route } from "./+types/actions.$actionId.preview";
import { renderPendingActionPreview } from "~/features/assistant/assistant-actions.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { notFound } from "~/utils/http-responses.server";

/** An assistant draft as the customer would see it, for the card's frame. */
export async function loader({ params, context }: Route.LoaderArgs) {
  const { organization, user } = context.get(organizationMembershipContext);
  const html = await renderPendingActionPreview({
    id: params.actionId,
    organization,
    userId: user.id,
  });
  if (!html) {
    throw notFound();
  }
  return new Response(html, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}
