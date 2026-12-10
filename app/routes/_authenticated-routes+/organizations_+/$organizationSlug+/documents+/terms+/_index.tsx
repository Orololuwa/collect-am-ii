import { ChevronRightIcon, PlusIcon, ScrollTextIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { data, href, Link } from "react-router";

import type { Route } from "./+types/_index";
import { Button } from "~/components/ui/button";
import { DocumentsTabs } from "~/features/documents/documents-tabs";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { retrieveTermsList } from "~/features/terms/terms-model.server";
import { getPageTitle } from "~/utils/get-page-title.server";

export async function loader({ params, context }: Route.LoaderArgs) {
  const { organization, headers } = context.get(organizationMembershipContext);
  const i18n = getInstance(context);
  const terms = await retrieveTermsList(organization.id);
  return data(
    {
      breadcrumb: {
        title: i18n.t("terms:breadcrumb"),
        to: href("/organizations/:organizationSlug/documents/terms", {
          organizationSlug: params.organizationSlug,
        }),
      },
      pageTitle: getPageTitle(i18n.t.bind(i18n), "terms:pageTitle"),
      terms: terms.map((item) => ({
        ...item,
        latest: item.latest
          ? { ...item.latest, createdAt: item.latest.createdAt.toISOString() }
          : null,
      })),
    },
    { headers },
  );
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

export default function TermsListRoute({
  loaderData,
  params,
}: Route.ComponentProps) {
  const { t, i18n } = useTranslation("terms", { keyPrefix: "list" });
  const { t: tDocuments } = useTranslation("documents");
  const organizationSlug = params.organizationSlug;
  const newUrl = href("/organizations/:organizationSlug/documents/terms/new", {
    organizationSlug,
  });
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
  });

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-semibold text-2xl tracking-tight">
            {tDocuments("title")}
          </h1>
          <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
        </div>
        <Button asChild>
          <Link to={newUrl}>
            <PlusIcon aria-hidden="true" />
            {t("new")}
          </Link>
        </Button>
      </header>

      <DocumentsTabs current="terms" organizationSlug={organizationSlug} />

      {loaderData.terms.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
          <ScrollTextIcon
            aria-hidden="true"
            className="size-10 text-muted-foreground"
          />
          <p className="font-medium">{t("emptyTitle")}</p>
          <p className="max-w-sm text-muted-foreground text-sm">
            {t("emptyDescription")}
          </p>
          <Button asChild>
            <Link to={newUrl}>
              <PlusIcon aria-hidden="true" />
              {t("new")}
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {loaderData.terms.map((item) => (
            <li key={item.id}>
              <Link
                className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50"
                to={href(
                  "/organizations/:organizationSlug/documents/terms/:termsId",
                  {
                    organizationSlug,
                    termsId: item.id,
                  },
                )}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="truncate font-medium">{item.name}</p>
                  <p className="truncate text-muted-foreground text-xs">
                    {[
                      item.latest
                        ? t("version", {
                            date: dateFormat.format(
                              new Date(item.latest.createdAt),
                            ),
                            version: item.latest.version,
                          })
                        : null,
                      t("usedBy", { count: item.usedBySteps }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
