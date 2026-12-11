import type { SubmissionResult } from "@conform-to/react/future";
import { useTranslation } from "react-i18next";
import { data, href } from "react-router";

import type { Route } from "./+types/letterhead";
import { LetterheadEditor } from "~/features/documents/components/letterhead-editor";
import { DocumentsTabs } from "~/features/documents/documents-tabs";
import { DEFAULT_LETTERHEAD } from "~/features/documents/letterhead";
import { retrieveLetterhead } from "~/features/documents/letterhead.server";
import { saveLetterheadAction } from "~/features/documents/letterhead-action.server";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { getPageTitle } from "~/utils/get-page-title.server";

export async function loader({ params, context }: Route.LoaderArgs) {
  const { organization, headers } = context.get(organizationMembershipContext);
  const i18n = getInstance(context);
  const letterhead = await retrieveLetterhead(organization.id);
  return data(
    {
      breadcrumb: {
        title: i18n.t("documents:letterhead.breadcrumb"),
        to: href("/organizations/:organizationSlug/documents/letterhead", {
          organizationSlug: params.organizationSlug,
        }),
      },
      organization: {
        billingEmail: organization.billingEmail,
        imageUrl: organization.imageUrl,
        name: organization.name,
      },
      pageTitle: getPageTitle(
        i18n.t.bind(i18n),
        "documents:letterhead.pageTitle",
      ),
      saved: letterhead !== null,
      settings: letterhead ?? DEFAULT_LETTERHEAD,
    },
    { headers },
  );
}

export async function action(args: Route.ActionArgs) {
  return await saveLetterheadAction(args);
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

export default function LetterheadRoute({
  loaderData,
  actionData,
  params,
}: Route.ComponentProps) {
  const { t } = useTranslation("documents");
  const lastResult =
    actionData && "result" in actionData
      ? (actionData.result as SubmissionResult)
      : undefined;
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-4 py-6 lg:px-6">
      <header className="flex max-w-2xl flex-col gap-1.5">
        <h1 className="font-semibold text-2xl tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("letterhead.description")}</p>
      </header>
      <DocumentsTabs
        current="letterhead"
        organizationSlug={params.organizationSlug}
      />
      <LetterheadEditor
        lastResult={lastResult}
        organization={loaderData.organization}
        saved={loaderData.saved}
        settings={loaderData.settings}
      />
    </div>
  );
}
