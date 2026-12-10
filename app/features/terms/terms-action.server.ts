import type { RouterContextProvider } from "react-router";
import { href } from "react-router";
import { z } from "zod";

import { termsContentSchema } from "./terms";
import {
  archiveTerms,
  createTerms,
  saveTermsVersion,
} from "./terms-model.server";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { badRequest, notFound } from "~/utils/http-responses.server";
import { redirectWithToast } from "~/utils/toast.server";

type ActionArgs = {
  request: Request;
  context: Readonly<RouterContextProvider>;
  params: { organizationSlug: string };
};

async function readContent(request: Request) {
  const formData = await request.formData();
  let clauses: unknown = [];
  try {
    clauses = JSON.parse(String(formData.get("clauses") ?? "[]"));
  } catch {
    clauses = null;
  }
  const result = termsContentSchema.safeParse({
    clauses,
    keyPoints: String(formData.get("keyPoints") ?? ""),
    name: String(formData.get("name") ?? ""),
  });
  if (!result.success) {
    const errors = [
      ...new Set(
        z
          .flattenError(result.error)
          .formErrors.concat(
            ...Object.values(z.flattenError(result.error).fieldErrors).flat(),
          )
          .filter((message) => message.startsWith("terms:")),
      ),
    ];
    return {
      errors: errors.length > 0 ? errors : ["terms:editor.errors.generic"],
      ok: false as const,
    };
  }
  return { data: result.data, ok: true as const };
}

/** Creates a set of terms and opens it. */
export async function createTermsAction({
  request,
  context,
  params,
}: ActionArgs) {
  const { organization, headers, user } = context.get(
    organizationMembershipContext,
  );
  const i18n = getInstance(context);
  const content = await readContent(request);
  if (!content.ok) {
    return badRequest({ errors: content.errors }, { headers });
  }
  const terms = await createTerms({
    ...content.data,
    organizationId: organization.id,
    userId: user.id,
  });
  return redirectWithToast(
    href("/organizations/:organizationSlug/documents/terms/:termsId", {
      organizationSlug: params.organizationSlug,
      termsId: terms.id,
    }),
    {
      title: i18n.t("terms:toasts.created", { name: terms.name }),
      type: "success",
    },
    { headers },
  );
}

/** Saves the terms; changed wording becomes the next version. */
export async function saveTermsAction(
  { request, context, params }: ActionArgs,
  termsId: string,
) {
  const { organization, headers, user } = context.get(
    organizationMembershipContext,
  );
  const i18n = getInstance(context);
  const content = await readContent(request);
  if (!content.ok) {
    return badRequest({ errors: content.errors }, { headers });
  }
  const saved = await saveTermsVersion({
    ...content.data,
    organizationId: organization.id,
    termsId,
    userId: user.id,
  });
  if (!saved) {
    throw notFound();
  }
  return redirectWithToast(
    href("/organizations/:organizationSlug/documents/terms/:termsId", {
      organizationSlug: params.organizationSlug,
      termsId,
    }),
    {
      title: saved.newVersion
        ? i18n.t("terms:toasts.versionSaved", { version: saved.newVersion })
        : i18n.t("terms:toasts.saved"),
      type: "success",
    },
    { headers },
  );
}

/** Archives the terms. Workflow steps stop using them; deals keep theirs. */
export async function archiveTermsAction(
  { context, params }: ActionArgs,
  termsId: string,
) {
  const { organization, headers } = context.get(organizationMembershipContext);
  const i18n = getInstance(context);
  const archived = await archiveTerms({
    organizationId: organization.id,
    termsId,
  });
  if (!archived) {
    throw notFound();
  }
  return redirectWithToast(
    href("/organizations/:organizationSlug/documents/terms", {
      organizationSlug: params.organizationSlug,
    }),
    { title: i18n.t("terms:toasts.archived"), type: "success" },
    { headers },
  );
}
