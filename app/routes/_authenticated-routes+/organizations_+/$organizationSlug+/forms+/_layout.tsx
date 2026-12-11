import { data, href, Outlet } from "react-router";

import type { Route } from "./+types/_layout";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";

/** Forms: responses from connected forms, and the forms themselves. */
export function loader({ params, context }: Route.LoaderArgs) {
  const { headers } = context.get(organizationMembershipContext);
  const i18n = getInstance(context);
  return data(
    {
      breadcrumb: {
        title: i18n.t("bookings:breadcrumb"),
        to: href("/organizations/:organizationSlug/forms", {
          organizationSlug: params.organizationSlug,
        }),
      },
    },
    { headers },
  );
}

export default function FormsLayout() {
  return <Outlet />;
}
