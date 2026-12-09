import type { TermsClause } from "./terms";
import { parseClauses, sameWording } from "./terms";
import { prisma } from "~/utils/database.server";

/** The organization's terms, newest version first, with what uses them. */
export async function retrieveTermsList(organizationId: string) {
  const terms = await prisma.terms.findMany({
    include: {
      _count: { select: { workflowSteps: true } },
      versions: {
        orderBy: { version: "desc" },
        select: { createdAt: true, id: true, version: true },
        take: 1,
      },
    },
    orderBy: { name: "asc" },
    where: { archivedAt: null, organizationId },
  });
  return terms.map((item) => ({
    id: item.id,
    latest: item.versions[0] ?? null,
    name: item.name,
    usedBySteps: item._count.workflowSteps,
  }));
}

export async function retrieveTerms({
  termsId,
  organizationId,
}: {
  termsId: string;
  organizationId: string;
}) {
  const terms = await prisma.terms.findFirst({
    include: {
      versions: {
        include: { createdBy: { select: { name: true } } },
        orderBy: { version: "desc" },
      },
      workflowSteps: {
        select: { workflow: { select: { id: true, name: true } } },
      },
    },
    where: { archivedAt: null, id: termsId, organizationId },
  });
  if (!terms) return null;
  const workflows = new Map(
    terms.workflowSteps.map(({ workflow }) => [workflow.id, workflow]),
  );
  return {
    id: terms.id,
    name: terms.name,
    versions: terms.versions.map((version) => ({
      clauses: parseClauses(version.clauses),
      createdAt: version.createdAt,
      createdByName: version.createdBy?.name ?? "",
      id: version.id,
      keyPoints: version.keyPoints,
      version: version.version,
    })),
    workflows: [...workflows.values()],
  };
}

/** Creates a set of terms with its first version. */
export async function createTerms({
  organizationId,
  userId,
  name,
  keyPoints,
  clauses,
}: {
  organizationId: string;
  userId: string | null;
  name: string;
  keyPoints: string;
  clauses: TermsClause[];
}) {
  return await prisma.terms.create({
    data: {
      name,
      organizationId,
      versions: {
        create: { clauses, createdById: userId, keyPoints, version: 1 },
      },
    },
    include: { versions: true },
  });
}

/**
 * Renames the terms and, when the wording changed, adds the next version.
 * Running deals keep the version they started with. Returns null if the
 * terms aren't the organization's.
 */
export async function saveTermsVersion({
  termsId,
  organizationId,
  userId,
  name,
  keyPoints,
  clauses,
}: {
  termsId: string;
  organizationId: string;
  userId: string | null;
  name: string;
  keyPoints: string;
  clauses: TermsClause[];
}) {
  return await prisma.$transaction(async (tx) => {
    const terms = await tx.terms.findFirst({
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
      where: { archivedAt: null, id: termsId, organizationId },
    });
    if (!terms) return null;
    await tx.terms.update({ data: { name }, where: { id: terms.id } });
    const latest = terms.versions[0];
    if (
      latest &&
      sameWording(
        { clauses: parseClauses(latest.clauses), keyPoints: latest.keyPoints },
        { clauses, keyPoints },
      )
    ) {
      return { newVersion: null };
    }
    const created = await tx.termsVersion.create({
      data: {
        clauses,
        createdById: userId,
        keyPoints,
        termsId: terms.id,
        version: (latest?.version ?? 0) + 1,
      },
    });
    return { newVersion: created.version };
  });
}

export async function archiveTerms({
  termsId,
  organizationId,
}: {
  termsId: string;
  organizationId: string;
}) {
  const { count } = await prisma.terms.updateMany({
    data: { archivedAt: new Date() },
    where: { archivedAt: null, id: termsId, organizationId },
  });
  // Steps stop asking for them; deals already running keep their version.
  if (count > 0) {
    await prisma.workflowStep.updateMany({
      data: { termsId: null },
      where: { termsId },
    });
  }
  return count > 0;
}

/** The latest version of each of these terms, for deals starting now. */
export async function latestTermsVersionIds(termsIds: string[]) {
  if (termsIds.length === 0) return new Map<string, string>();
  const versions = await prisma.termsVersion.findMany({
    distinct: ["termsId"],
    orderBy: [{ termsId: "asc" }, { version: "desc" }],
    select: { id: true, termsId: true },
    where: { termsId: { in: termsIds } },
  });
  return new Map(versions.map((version) => [version.termsId, version.id]));
}
