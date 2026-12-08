import { data } from "react-router";

import type { Route } from "./+types/documents.$documentId";
import { deleteBusinessDocument } from "~/features/assistant/assistant-documents.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";

/** Removes a business document; the assistant stops reading it at once. */
export async function action({ params, context }: Route.ActionArgs) {
  const { organization, headers } = context.get(organizationMembershipContext);
  const deleted = await deleteBusinessDocument({
    documentId: params.documentId,
    organizationId: organization.id,
  });
  return deleted
    ? data({ ok: true as const }, { headers })
    : data({ error: "notFound", ok: false as const }, { headers, status: 404 });
}
