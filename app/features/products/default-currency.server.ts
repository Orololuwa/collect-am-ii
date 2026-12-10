import { prisma } from "~/utils/database.server";

/** The currency most of the organization's products use, else NGN. */
export async function defaultCurrency(organizationId: string) {
  const counts = await prisma.product.groupBy({
    _count: { _all: true },
    by: ["currency"],
    where: { archivedAt: null, organizationId },
  });
  const [mostUsed] = counts.sort((a, b) => b._count._all - a._count._all);
  return mostUsed?.currency ?? "NGN";
}
