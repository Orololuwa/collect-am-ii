import { describe, expect, test } from "vitest";

import { setupUserWithOrgAndAddAsMember } from "./server-test-utils";
import { createPopulatedOrganization } from "~/features/organizations/organizations-factories.server";
import { saveOrganizationToDatabase } from "~/features/organizations/organizations-model.server";
import { prisma } from "~/utils/database.server";

describe("setupUserWithOrgAndAddAsMember()", () => {
  test("given: an organization whose slug is already taken, should: return the slug it was saved with", async () => {
    // Another organization (e.g. from a test running in parallel) has the slug.
    const existing = createPopulatedOrganization();
    await saveOrganizationToDatabase(existing);

    try {
      const { organization } = await setupUserWithOrgAndAddAsMember({
        organization: createPopulatedOrganization({ slug: existing.slug }),
      });
      const saved = await prisma.organization.findUniqueOrThrow({
        where: { id: organization.id },
      });

      expect(organization.slug).not.toEqual(existing.slug);
      expect(organization.slug).toEqual(saved.slug);
    } finally {
      await prisma.organization.delete({ where: { id: existing.id } });
    }
  });
});
