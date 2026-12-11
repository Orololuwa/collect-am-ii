import { redirect } from "react-router";

import type { Route } from "./+types/templates.$";

/** Templates moved to Documents; old links and bookmarks land there. */
export function loader({ params, request }: Route.LoaderArgs) {
  const { search } = new URL(request.url);
  const rest = params["*"] ? `/${params["*"]}` : "";
  return redirect(
    `/organizations/${params.organizationSlug}/documents${rest}${search}`,
    301,
  );
}
