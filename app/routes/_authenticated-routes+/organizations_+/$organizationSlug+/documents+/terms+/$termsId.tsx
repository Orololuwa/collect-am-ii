import { ArchiveIcon, EyeIcon, FileDownIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { data, Form, href, Link, useNavigation } from "react-router";

import type { Route } from "./+types/$termsId";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { TermsEditor } from "~/features/terms/components/terms-editor";
import {
  archiveTermsAction,
  saveTermsAction,
} from "~/features/terms/terms-action.server";
import { ARCHIVE_TERMS_INTENT } from "~/features/terms/terms-constants";
import { retrieveTerms } from "~/features/terms/terms-model.server";
import { getPageTitle } from "~/utils/get-page-title.server";
import { notFound } from "~/utils/http-responses.server";

export async function loader({ params, context }: Route.LoaderArgs) {
  const { organization, headers } = context.get(organizationMembershipContext);
  const i18n = getInstance(context);
  const terms = await retrieveTerms({
    organizationId: organization.id,
    termsId: params.termsId,
  });
  if (!terms) {
    throw notFound();
  }
  return data(
    {
      breadcrumb: {
        title: terms.name,
        to: href("/organizations/:organizationSlug/documents/terms/:termsId", {
          organizationSlug: params.organizationSlug,
          termsId: terms.id,
        }),
      },
      pageTitle: getPageTitle(i18n.t.bind(i18n), "terms:pageTitle"),
      terms: {
        ...terms,
        versions: terms.versions.map((version) => ({
          ...version,
          createdAt: version.createdAt.toISOString(),
        })),
      },
    },
    { headers },
  );
}

export async function action(args: Route.ActionArgs) {
  const intent = (await args.request.clone().formData()).get("intent");
  if (intent === ARCHIVE_TERMS_INTENT) {
    return await archiveTermsAction(args, args.params.termsId);
  }
  return await saveTermsAction(args, args.params.termsId);
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

export default function TermsRoute({
  loaderData,
  actionData,
  params,
}: Route.ComponentProps) {
  const { t, i18n } = useTranslation("terms");
  const navigation = useNavigation();
  const { terms } = loaderData;
  const [latest] = terms.versions;
  const [previewId, setPreviewId] = useState<string | null>(null);
  const pdfUrl = (versionId: string) =>
    href(
      "/organizations/:organizationSlug/documents/terms/:termsId/versions/:versionId/pdf",
      {
        organizationSlug: params.organizationSlug,
        termsId: terms.id,
        versionId,
      },
    );
  const previewed = terms.versions.find((version) => version.id === previewId);
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-6 px-4 py-6 lg:px-6">
      <header className="space-y-1">
        <p className="text-muted-foreground text-sm">
          <Link
            className="hover:underline"
            to={href("/organizations/:organizationSlug/documents/terms", {
              organizationSlug: params.organizationSlug,
            })}
          >
            {t("list.title")}
          </Link>
        </p>
        <h1 className="font-semibold text-2xl tracking-tight">{terms.name}</h1>
      </header>

      {previewed ? (
        <section
          aria-label={t("versions.previewTitle", {
            version: previewed.version,
          })}
          className="flex flex-col gap-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              {t("versions.previewTitle", { version: previewed.version })}
            </h2>
            <Button
              onClick={() => setPreviewId(null)}
              size="sm"
              variant="ghost"
            >
              {t("versions.closePreview")}
            </Button>
          </div>
          <iframe
            className="h-[70vh] min-h-[480px] w-full rounded-lg border bg-white"
            // No scripts; same-origin is safe without them.
            sandbox="allow-same-origin"
            src={`${pdfUrl(previewed.id)}?view=html`}
            title={t("versions.previewTitle", { version: previewed.version })}
          />
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <TermsEditor
            defaults={{
              clauses: latest?.clauses ?? [],
              keyPoints: latest?.keyPoints ?? "",
              name: terms.name,
            }}
            errors={
              actionData && "errors" in actionData ? actionData.errors : []
            }
            isSaving={
              navigation.state === "submitting" &&
              navigation.formData?.get("intent") !== ARCHIVE_TERMS_INTENT
            }
            key={latest?.id}
            submitLabel={t("editor.save")}
          />
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto">
          <Card>
            <CardHeader>
              <CardTitle>{t("versions.title")}</CardTitle>
              <CardDescription>{t("versions.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="flex flex-col gap-3">
                {terms.versions.map((version) => (
                  <li
                    className="flex items-start justify-between gap-2 text-sm"
                    key={version.id}
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        {t("versions.version", { version: version.version })}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {dateFormat.format(new Date(version.createdAt))}
                        {version.createdByName
                          ? ` · ${version.createdByName}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        aria-pressed={previewId === version.id}
                        onClick={() =>
                          setPreviewId((current) =>
                            current === version.id ? null : version.id,
                          )
                        }
                        size="sm"
                        type="button"
                        variant={
                          previewId === version.id ? "secondary" : "ghost"
                        }
                      >
                        <EyeIcon aria-hidden="true" />
                        {t("versions.preview")}
                      </Button>
                      <Button asChild size="sm" variant="ghost">
                        <a download href={pdfUrl(version.id)}>
                          <FileDownIcon aria-hidden="true" />
                          {t("versions.pdf")}
                        </a>
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("usedBy.title")}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {terms.workflows.length === 0 ? (
                <p className="text-muted-foreground">{t("usedBy.none")}</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {terms.workflows.map((workflow) => (
                    <li key={workflow.id}>
                      <Link
                        className="hover:underline"
                        to={href(
                          "/organizations/:organizationSlug/workflows/:workflowId",
                          {
                            organizationSlug: params.organizationSlug,
                            workflowId: workflow.id,
                          },
                        )}
                      >
                        {workflow.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Form className="flex flex-col gap-2" method="POST">
            <Button
              className="self-start"
              name="intent"
              type="submit"
              value={ARCHIVE_TERMS_INTENT}
              variant="outline"
            >
              <ArchiveIcon aria-hidden="true" />
              {t("archive")}
            </Button>
            <p className="text-muted-foreground text-xs">{t("archiveHint")}</p>
          </Form>
        </aside>
      </div>
    </div>
  );
}
