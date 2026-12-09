import type { Route } from "./+types/$token_.documents.$documentId.terms";
import { retrieveDealForShareToken } from "~/features/deals/deal-room.server";
import { renderDealTermsPdf } from "~/features/terms/terms-pdf.server";
import { contentDisposition } from "~/utils/content-disposition.server";
import { prisma } from "~/utils/database.server";
import { notFound } from "~/utils/http-responses.server";

/**
 * The terms that come with a sent document, as a PDF. Once the customer has
 * accepted them, the copy says who accepted them and when.
 */
export async function loader({ params }: Route.LoaderArgs) {
  const deal = await retrieveDealForShareToken(params.token);
  if (!deal) {
    throw notFound();
  }
  const document = await prisma.dealDocument.findFirst({
    select: { id: true },
    where: { dealId: deal.id, id: params.documentId, status: { not: "draft" } },
  });
  const rendered = document ? await renderDealTermsPdf(document.id) : null;
  if (!rendered) {
    throw notFound();
  }
  return new Response(new Uint8Array(rendered.pdf), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": contentDisposition(
        "attachment",
        rendered.filename,
      ),
      "Content-Type": "application/pdf",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
