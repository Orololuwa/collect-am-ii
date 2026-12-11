import { supportedCurrencyOr } from "~/features/templates/shared/common-currencies";
import { prisma } from "~/utils/database.server";

/**
 * The currency most of the organization's products use, when businesses can
 * still choose it; else the default (naira).
 */
export async function defaultCurrency(organizationId: string) {
  const counts = await prisma.product.groupBy({
    _count: { _all: true },
    by: ["currency"],
    where: { archivedAt: null, organizationId },
  });
  const [mostUsed] = counts.sort((a, b) => b._count._all - a._count._all);
  return supportedCurrencyOr(mostUsed?.currency);
}
