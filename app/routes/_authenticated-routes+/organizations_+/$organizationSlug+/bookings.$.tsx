import { redirect } from "react-router";

import type { Route } from "./+types/bookings.$";

/**
 * Bookings moved to Forms, and its connected forms to Forms → Connected
 * forms. Old links, including those in notification emails, land there.
 */
export function loader({ params, request }: Route.LoaderArgs) {
  const { search } = new URL(request.url);
  const rest = (params["*"] ?? "").replace(/^forms(?=\/|$)/, "connected");
  return redirect(
    `/organizations/${params.organizationSlug}/forms${rest ? `/${rest}` : ""}${search}`,
    301,
  );
}
