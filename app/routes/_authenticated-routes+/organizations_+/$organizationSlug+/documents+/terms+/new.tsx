import { useTranslation } from "react-i18next";
import { data, href, useNavigation } from "react-router";

import type { Route } from "./+types/new";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { TermsEditor } from "~/features/terms/components/terms-editor";
import { createTermsAction } from "~/features/terms/terms-action.server";
import { getPageTitle } from "~/utils/get-page-title.server";

export async function loader({ params, context }: Route.LoaderArgs) {
  const { headers } = context.get(organizationMembershipContext);
  const i18n = getInstance(context);
  return data(
    {
      breadcrumb: {
        title: i18n.t("terms:newBreadcrumb"),
        to: href("/organizations/:organizationSlug/documents/terms/new", {
          organizationSlug: params.organizationSlug,
        }),
      },
      pageTitle: getPageTitle(i18n.t.bind(i18n), "terms:newPageTitle"),
    },
    { headers },
  );
}

export async function action(args: Route.ActionArgs) {
  return await createTermsAction(args);
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

export default function NewTermsRoute({ actionData }: Route.ComponentProps) {
  const { t } = useTranslation("terms");
  const navigation = useNavigation();
  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-1 flex-col gap-6 px-4 py-6 lg:px-6">
      <header className="space-y-1">
        <h1 className="font-semibold text-2xl tracking-tight">
          {t("newTitle")}
        </h1>
        <p className="max-w-2xl text-muted-foreground">{t("newDescription")}</p>
      </header>
      <TermsEditor
        defaults={{ clauses: [], keyPoints: "", name: "" }}
        errors={actionData && "errors" in actionData ? actionData.errors : []}
        isSaving={navigation.state === "submitting"}
        submitLabel={t("editor.create")}
      />
    </div>
  );
}
