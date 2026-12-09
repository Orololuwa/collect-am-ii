import type { Route } from "./+types/$termsId_.versions.$versionId.pdf";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { generatePDF } from "~/features/templates/shared/utils/pdf-generator.server";
import {
  loadTermsVersion,
  renderTermsHtml,
  termsStyleFor,
} from "~/features/terms/terms-pdf.server";
import { notFound } from "~/utils/http-responses.server";

/**
 * One version of the terms as a PDF, styled like the organization's default
 * quote, to check before customers see it.
 */
export async function loader({ params, context }: Route.LoaderArgs) {
  const { organization } = context.get(organizationMembershipContext);
  const loaded = await loadTermsVersion(params.versionId);
  if (
    !loaded ||
    loaded.organization.id !== organization.id ||
    loaded.version.termsId !== params.termsId
  ) {
    throw notFound();
  }
  const style = await termsStyleFor({
    organizationId: organization.id,
    templateId: null,
    type: "quote",
  });
  const pdf = await generatePDF(renderTermsHtml({ ...loaded, style }));
  const name = `${loaded.termsName} v${loaded.version.version}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${name.replace(/"/g, "")}"`,
      "Content-Type": "application/pdf",
    },
  });
}
