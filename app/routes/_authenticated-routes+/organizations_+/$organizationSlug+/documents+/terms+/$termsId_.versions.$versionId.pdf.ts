import type { Route } from "./+types/$termsId_.versions.$versionId.pdf";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { generatePDF } from "~/features/templates/shared/utils/pdf-generator.server";
import {
  loadTermsVersion,
  renderTermsHtml,
  termsLookFor,
} from "~/features/terms/terms-pdf.server";
import { contentDisposition } from "~/utils/content-disposition.server";
import { notFound } from "~/utils/http-responses.server";

/**
 * One version of the terms as a PDF, with the letterhead (or styled like the
 * organization's default quote), to check before customers see it. `?view=html` returns the page for
 * the preview instead.
 */
export async function loader({ params, context, request }: Route.LoaderArgs) {
  const { organization } = context.get(organizationMembershipContext);
  const loaded = await loadTermsVersion(params.versionId);
  if (
    !loaded ||
    loaded.organization.id !== organization.id ||
    loaded.version.termsId !== params.termsId
  ) {
    throw notFound();
  }
  const { style, letterhead } = await termsLookFor({
    organization,
    organizationId: organization.id,
    templateId: null,
    type: "quote",
  });
  const html = renderTermsHtml({ ...loaded, letterhead, style });
  // ?view=html shows the page itself, for the preview on the terms page.
  if (new URL(request.url).searchParams.get("view") === "html") {
    return new Response(html, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  }
  const pdf = await generatePDF(html);
  const name = `${loaded.termsName} v${loaded.version.version}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": contentDisposition("inline", name),
      "Content-Type": "application/pdf",
    },
  });
}
