import type { SubmissionResult } from "@conform-to/react/future";
import { useForm } from "@conform-to/react/future";
import { coerceFormValue } from "@conform-to/zod/v4/future";
import { ChevronRightIcon, PlugIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { data, Form, href, Link, useNavigation } from "react-router";

import type { Route } from "./+types/connected._index";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "~/components/ui/field";
import { Input, inputClassName } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { createBookingFormAction } from "~/features/bookings/bookings-action.server";
import { CREATE_BOOKING_FORM_INTENT } from "~/features/bookings/bookings-constants";
import {
  retrieveActiveWorkflows,
  retrieveBookingSources,
} from "~/features/bookings/bookings-model.server";
import { createBookingFormSchema } from "~/features/bookings/bookings-schemas";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { cn } from "~/lib/utils";
import { getPageTitle } from "~/utils/get-page-title.server";

export async function loader({ params, context }: Route.LoaderArgs) {
  const { organization, headers } = context.get(organizationMembershipContext);
  const i18n = getInstance(context);
  const [sources, workflows] = await Promise.all([
    retrieveBookingSources(organization.id),
    retrieveActiveWorkflows(organization.id),
  ]);

  return data(
    {
      breadcrumb: {
        title: i18n.t("bookings:formsBreadcrumb"),
        to: href("/organizations/:organizationSlug/forms/connected", {
          organizationSlug: params.organizationSlug,
        }),
      },
      pageTitle: getPageTitle(i18n.t.bind(i18n), "bookings:formsPageTitle"),
      sources: sources.map((source) => ({
        bookings: source._count.requests,
        id: source.id,
        lastReceivedAt: source.lastReceivedAt?.toISOString() ?? null,
        name: source.name,
        paused: source.pausedAt !== null,
        workflowName: source.workflow?.name ?? null,
      })),
      workflows,
    },
    { headers },
  );
}

export async function action(args: Route.ActionArgs) {
  return await createBookingFormAction(args);
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

function ConnectFormCard({
  workflows,
  lastResult,
}: {
  workflows: { id: string; name: string }[];
  lastResult?: SubmissionResult;
}) {
  const { t } = useTranslation("bookings", { keyPrefix: "forms" });
  const navigation = useNavigation();
  const creating =
    navigation.state !== "idle" &&
    navigation.formData?.get("intent") === CREATE_BOOKING_FORM_INTENT;
  const { form, fields } = useForm(coerceFormValue(createBookingFormSchema), {
    lastResult,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("addTitle")}</CardTitle>
        <CardDescription>{t("addDescription")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Form className="flex flex-col gap-4" method="POST" {...form.props}>
          <input
            name="intent"
            type="hidden"
            value={CREATE_BOOKING_FORM_INTENT}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={fields.name.ariaInvalid}>
              <FieldLabel htmlFor={fields.name.id}>{t("name")}</FieldLabel>
              <Input {...fields.name.inputProps} autoComplete="off" />
              <FieldError
                errors={fields.name.errors}
                id={fields.name.errorId}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={fields.workflowId.id}>
                {t("workflow")}
              </FieldLabel>
              <select
                {...fields.workflowId.inputProps}
                className={cn(inputClassName, "read-only:opacity-100")}
                defaultValue=""
              >
                <option value="">{t("noWorkflow")}</option>
                {workflows.map((workflow) => (
                  <option key={workflow.id} value={workflow.id}>
                    {workflow.name}
                  </option>
                ))}
              </select>
              <FieldDescription>{t("workflowHint")}</FieldDescription>
            </Field>
          </div>
          <Button className="self-start" disabled={creating} type="submit">
            {creating ? <Spinner /> : <PlugIcon aria-hidden="true" />}
            {creating ? t("creating") : t("create")}
          </Button>
        </Form>
      </CardContent>
    </Card>
  );
}

export default function BookingFormsRoute({
  loaderData,
  actionData,
  params,
}: Route.ComponentProps) {
  const { t, i18n } = useTranslation("bookings", { keyPrefix: "forms" });
  const { sources, workflows } = loaderData;
  const organizationSlug = params.organizationSlug;
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
  });
  const lastResult =
    actionData && "result" in actionData
      ? (actionData.result as SubmissionResult)
      : undefined;

  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-1 flex-col gap-6 px-4 py-6 lg:px-6">
      <header className="space-y-1">
        <h1 className="font-semibold text-2xl tracking-tight">{t("title")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
      </header>

      {sources.length === 0 ? (
        <p className="rounded-xl border border-dashed px-6 py-8 text-center text-muted-foreground text-sm">
          {t("empty")}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {sources.map((source) => (
            <li key={source.id}>
              <Link
                className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50"
                to={href(
                  "/organizations/:organizationSlug/forms/connected/:sourceId",
                  { organizationSlug, sourceId: source.id },
                )}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">{source.name}</span>
                    <Badge variant={source.paused ? "outline" : "secondary"}>
                      {source.paused ? t("statusPaused") : t("statusActive")}
                    </Badge>
                  </div>
                  <p className="truncate text-muted-foreground text-xs">
                    {[
                      source.workflowName,
                      t("bookingsCount", { count: source.bookings }),
                      source.lastReceivedAt
                        ? t("lastReceived", {
                            date: dateFormat.format(
                              new Date(source.lastReceivedAt),
                            ),
                          })
                        : t("never"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <span className="hidden text-muted-foreground text-sm sm:inline">
                  {t("open")}
                </span>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ConnectFormCard lastResult={lastResult} workflows={workflows} />
    </div>
  );
}
