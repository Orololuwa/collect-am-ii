import type { SubmissionResult } from "@conform-to/react/future";
import { useForm } from "@conform-to/react/future";
import { coerceFormValue } from "@conform-to/zod/v4/future";
import { CheckIcon, CopyIcon, KeyRoundIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { data, Form, href, Link, useNavigation } from "react-router";

import type { Route } from "./+types/connected.$sourceId";
import { StickyActionBar } from "~/components/sticky-action-bar";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "~/components/ui/field";
import { Input, inputClassName } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { Textarea } from "~/components/ui/textarea";
import { buildAppsScript } from "~/features/bookings/apps-script";
import {
  BOOKING_FIELDS,
  parseFieldMap,
  parseQuestions,
} from "~/features/bookings/booking-fields";
import { retrieveQuoteMapEditor } from "~/features/bookings/booking-quote.server";
import {
  archiveBookingFormAction,
  saveBookingFormAction,
} from "~/features/bookings/bookings-action.server";
import {
  ARCHIVE_BOOKING_FORM_INTENT,
  SAVE_BOOKING_FORM_INTENT,
} from "~/features/bookings/bookings-constants";
import {
  retrieveActiveMembers,
  retrieveActiveWorkflows,
  retrieveBookingSource,
} from "~/features/bookings/bookings-model.server";
import { saveBookingFormSchema } from "~/features/bookings/bookings-schemas";
import { QuoteMapEditor } from "~/features/bookings/components/quote-map-editor";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { getOrganizationApiKey } from "~/features/organizations/settings/api-keys/api-key-model.server";
import { cn } from "~/lib/utils";
import { getPageTitle } from "~/utils/get-page-title.server";
import { notFound } from "~/utils/http-responses.server";

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const { organization, headers } = context.get(organizationMembershipContext);
  const i18n = getInstance(context);
  const source = await retrieveBookingSource({
    organizationId: organization.id,
    sourceId: params.sourceId,
  });
  if (!source) {
    throw notFound();
  }
  const [members, workflows, apiKey, quoteMap] = await Promise.all([
    retrieveActiveMembers(organization.id),
    retrieveActiveWorkflows(organization.id),
    getOrganizationApiKey(organization.id),
    retrieveQuoteMapEditor({
      organizationId: organization.id,
      quoteMap: source.quoteMap,
      sourceId: source.id,
    }),
  ]);
  const appUrl = (process.env.APP_URL || new URL(request.url).origin).replace(
    /\/$/,
    "",
  );
  const endpointUrl = `${appUrl}/api/v1/booking-sources/${source.id}/responses`;

  return data(
    {
      apiKeyPrefix: apiKey?.keyPrefix ?? null,
      breadcrumb: {
        title: source.name,
        to: href("/organizations/:organizationSlug/forms/connected/:sourceId", {
          organizationSlug: params.organizationSlug,
          sourceId: source.id,
        }),
      },
      members,
      quoteMap,
      pageTitle: getPageTitle(i18n.t.bind(i18n), "bookings:formPageTitle"),
      script: buildAppsScript(endpointUrl),
      source: {
        fieldMap: parseFieldMap(source.fieldMap),
        id: source.id,
        name: source.name,
        notifyEmails: source.notifyEmails,
        paused: source.pausedAt !== null,
        questions: parseQuestions(source.questions),
        recipientIds: source.recipients.map((recipient) => recipient.userId),
        workflowId: source.workflowId ?? "",
      },
      workflows,
    },
    { headers },
  );
}

export async function action(args: Route.ActionArgs) {
  const intent = (await args.request.clone().formData()).get("intent");
  if (intent === ARCHIVE_BOOKING_FORM_INTENT) {
    return await archiveBookingFormAction(args, args.params.sourceId);
  }
  return await saveBookingFormAction(args, args.params.sourceId);
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

function CopyScriptButton({ script }: { script: string }) {
  const { t } = useTranslation("bookings", { keyPrefix: "forms" });
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <div className="flex items-center gap-3">
      <Button
        onClick={() => {
          navigator.clipboard.writeText(script).then(
            () => setState("copied"),
            () => setState("failed"),
          );
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        {state === "copied" ? (
          <CheckIcon aria-hidden="true" />
        ) : (
          <CopyIcon aria-hidden="true" />
        )}
        {state === "copied" ? t("copied") : t("copy")}
      </Button>
      {state === "failed" ? (
        <output className="text-muted-foreground text-xs">
          {t("copyFailed")}
        </output>
      ) : null}
    </div>
  );
}

export default function BookingFormRoute({
  loaderData,
  actionData,
  params,
}: Route.ComponentProps) {
  const { t } = useTranslation("bookings", { keyPrefix: "forms" });
  const { t: tFields } = useTranslation("bookings", {
    keyPrefix: "detail.fields",
  });
  const { source, members, workflows, script, apiKeyPrefix, quoteMap } =
    loaderData;
  const navigation = useNavigation();
  const saving =
    navigation.state !== "idle" &&
    navigation.formData?.get("intent") === SAVE_BOOKING_FORM_INTENT;
  const lastResult =
    actionData && "result" in actionData
      ? (actionData.result as SubmissionResult)
      : undefined;
  const { form, fields } = useForm(coerceFormValue(saveBookingFormSchema), {
    lastResult,
  });
  const recipientIds = new Set(source.recipientIds);
  const formError = form.errors?.[0];
  const quoteMapIssue = /^bookings:forms\.quoteMap\.(\w+)$/.exec(
    formError ?? "",
  )?.[1] as "invalid" | "unknownProduct" | "unknownQuestion" | undefined;
  const formErrorText = quoteMapIssue
    ? t(`quoteMap.${quoteMapIssue}`)
    : t("reload");

  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-1 flex-col gap-6 px-4 py-6 lg:px-6">
      <header className="space-y-1">
        <p className="text-muted-foreground text-sm">
          <Link
            className="hover:underline"
            to={href("/organizations/:organizationSlug/forms/connected", {
              organizationSlug: params.organizationSlug,
            })}
          >
            {t("title")}
          </Link>
        </p>
        <h1 className="font-semibold text-2xl tracking-tight">{source.name}</h1>
      </header>

      <Form className="flex flex-col gap-6" method="POST" {...form.props}>
        <input name="intent" type="hidden" value={SAVE_BOOKING_FORM_INTENT} />
        <Card>
          <CardHeader>
            <CardTitle>{t("settings")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={fields.name.ariaInvalid}>
                <FieldLabel htmlFor={fields.name.id}>{t("name")}</FieldLabel>
                <Input
                  {...fields.name.inputProps}
                  autoComplete="off"
                  defaultValue={source.name}
                />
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
                  defaultValue={source.workflowId}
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

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-medium text-sm">
                {t("recipients")}
              </legend>
              {members.map((member) => (
                <label
                  className="flex min-h-9 items-center gap-3 text-sm"
                  htmlFor={`recipient-${member.id}`}
                  key={member.id}
                >
                  <Checkbox
                    defaultChecked={recipientIds.has(member.id)}
                    id={`recipient-${member.id}`}
                    name="recipientIds"
                    value={member.id}
                  />
                  <span className="min-w-0">
                    <span className="block truncate">{member.name}</span>
                    <span className="block truncate text-muted-foreground text-xs">
                      {member.email}
                    </span>
                  </span>
                </label>
              ))}
              <p className="text-muted-foreground text-sm">
                {t("recipientsHint")}
              </p>
            </fieldset>

            <Field data-invalid={fields.notifyEmails.ariaInvalid}>
              <FieldLabel htmlFor={fields.notifyEmails.id}>
                {t("notifyEmails")}
              </FieldLabel>
              <Textarea
                {...fields.notifyEmails.inputProps}
                defaultValue={source.notifyEmails.join("\n")}
                placeholder="bookings@example.com"
                rows={3}
              />
              <FieldDescription>{t("notifyEmailsHint")}</FieldDescription>
              <FieldError
                errors={fields.notifyEmails.errors}
                id={fields.notifyEmails.errorId}
              />
            </Field>

            <label
              className="flex items-start gap-3 text-sm"
              htmlFor="booking-form-paused"
            >
              <Checkbox
                className="mt-0.5"
                defaultChecked={source.paused}
                id="booking-form-paused"
                name="paused"
              />
              <span>
                <span className="block font-medium">{t("paused")}</span>
                <span className="block text-muted-foreground">
                  {t("pausedHint")}
                </span>
              </span>
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("fieldMap")}</CardTitle>
            <CardDescription>
              {source.questions.length > 0
                ? t("fieldMapHint")
                : t("fieldMapWaiting")}
            </CardDescription>
          </CardHeader>
          {source.questions.length > 0 ? (
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {BOOKING_FIELDS.map((field) => (
                <Field key={field}>
                  <FieldLabel htmlFor={`field-map-${field}`}>
                    {tFields(field)}
                  </FieldLabel>
                  <select
                    className={cn(inputClassName, "read-only:opacity-100")}
                    defaultValue={source.fieldMap[field] ?? ""}
                    id={`field-map-${field}`}
                    name={`fieldMap.${field}`}
                  >
                    <option value="">{t("notMapped")}</option>
                    {source.questions.map((question) => (
                      <option key={question.itemId} value={question.itemId}>
                        {question.question}
                      </option>
                    ))}
                  </select>
                </Field>
              ))}
            </CardContent>
          ) : null}
        </Card>

        <QuoteMapEditor {...quoteMap} questions={source.questions} />

        <StickyActionBar>
          <Button disabled={saving} type="submit">
            {saving ? <Spinner /> : null}
            {saving ? t("saving") : t("save")}
          </Button>
          {formError ? (
            <p className="text-destructive text-sm" role="alert">
              {formErrorText}
            </p>
          ) : null}
        </StickyActionBar>
      </Form>

      <Card>
        <CardHeader>
          <CardTitle>{t("setup")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 text-sm">
          <ol className="list-decimal space-y-1.5 pl-5">
            {(["step1", "step2", "step3", "step4", "step5"] as const).map(
              (step) => (
                <li key={step}>{t(`setupSteps.${step}`)}</li>
              ),
            )}
          </ol>
          <div className="flex items-start gap-3 rounded-lg bg-muted/60 p-3">
            <KeyRoundIcon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            />
            <div className="space-y-2">
              <p>
                {apiKeyPrefix
                  ? t("apiKeyReady", { prefix: apiKeyPrefix })
                  : t("apiKeyMissing")}
              </p>
              <Button asChild size="sm" variant="outline">
                <Link
                  to={href(
                    "/organizations/:organizationSlug/settings/api-keys",
                    {
                      organizationSlug: params.organizationSlug,
                    },
                  )}
                >
                  {t("openApiKeys")}
                </Link>
              </Button>
            </div>
          </div>
          <p className="text-muted-foreground">{t("verifiedEmail")}</p>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{t("script")}</span>
              <CopyScriptButton script={script} />
            </div>
            <pre className="max-h-96 overflow-auto rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed">
              <code>{script}</code>
            </pre>
          </div>
        </CardContent>
      </Card>

      <Form
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed p-4"
        method="POST"
      >
        <p className="max-w-xl text-muted-foreground text-sm">
          {t("archiveHint")}
        </p>
        <Button
          name="intent"
          type="submit"
          value={ARCHIVE_BOOKING_FORM_INTENT}
          variant="outline"
        >
          {t("archive")}
        </Button>
      </Form>
    </div>
  );
}
