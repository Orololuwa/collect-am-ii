import { report } from "@conform-to/react/future";
import { coerceFormValue } from "@conform-to/zod/v4/future";
import type { RouterContextProvider } from "react-router";
import { data } from "react-router";

import { saveLetterhead } from "./letterhead.server";
import { letterheadFormSchema, MAX_LOGO_BYTES } from "./letterhead-schemas";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { combineHeaders } from "~/utils/combine-headers.server";
import { createToastHeaders } from "~/utils/toast.server";
import { validateFormData } from "~/utils/validate-form-data.server";

/** Saves the letterhead from the Documents → Letterhead page. */
export async function saveLetterheadAction({
  request,
  context,
}: {
  request: Request;
  context: Readonly<RouterContextProvider>;
}) {
  const { organization, headers, user } = context.get(
    organizationMembershipContext,
  );
  const i18n = getInstance(context);
  const result = await validateFormData(
    request,
    coerceFormValue(letterheadFormSchema),
    { maxFileSize: MAX_LOGO_BYTES },
  );
  if (!result.success) {
    return result.response;
  }
  const { intent: _intent, logo, logoSource, ...settings } = result.data;
  await saveLetterhead({
    logo,
    organizationId: organization.id,
    settings,
    useOrganizationLogo: logoSource === "organization",
    userId: user.id,
  });
  return data(
    { result: report(result.submission, { reset: false }) },
    {
      headers: combineHeaders(
        headers,
        await createToastHeaders({
          title: i18n.t("documents:letterhead.saved"),
          type: "success",
        }),
      ),
    },
  );
}
