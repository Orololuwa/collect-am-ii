import { describe, expect, test } from "vitest";

import { buildDraftCard } from "./assistant-conversations.server";
import { runAssistantTool } from "./assistant-tools.server";
import { templateChoices } from "./template-choices.server";
import { createPopulatedCustomer } from "~/features/customers/customers-factories.server";
import { getStarterTemplates } from "~/features/templates/shared/templates-library.server";
import { WORKFLOW_SAMPLES } from "~/features/workflows/workflow-samples";
import { saveWorkflowWithStepsToDatabase } from "~/features/workflows/workflows-model.server";
import { setupUserWithOrgAndAddAsMember } from "~/test/server-test-utils";
import { prisma } from "~/utils/database.server";

async function setup() {
  const { organization, user } = await setupUserWithOrgAndAddAsMember();
  const customer = await prisma.customer.create({
    data: createPopulatedCustomer({ organizationId: organization.id }),
  });
  const product = await prisma.product.create({
    data: {
      currency: "NGN",
      name: "Unforgettable Moment",
      organizationId: organization.id,
      unitPriceMinor: 35_000_000,
    },
  });
  const workflow = await saveWorkflowWithStepsToDatabase({
    description: "",
    name: "Freelance job",
    organizationId: organization.id,
    sampleKey: "freelanceJob",
    steps: WORKFLOW_SAMPLES.freelanceJob.map(({ stepName, ...settings }) => ({
      ...settings,
      name: stepName,
      templateId: null,
    })),
  });
  // The one quote template the business has, like "Simple Quote (Copy)".
  const own = await prisma.template.create({
    data: {
      colorPalette: [],
      globalStyles: {},
      isDefault: true,
      name: "Simple Quote (Copy)",
      organizationId: organization.id,
      sections: [],
      type: "quote",
    },
  });
  const context = { organizationId: organization.id, userId: user.id };
  return { context, customer, organization, own, product, workflow };
}

describe("template choices", () => {
  test("given: one quote template, should: list it first, then every built-in quote design", async () => {
    const { context, own } = await setup();
    const designs = getStarterTemplates("quote");

    const choices = await templateChoices(context.organizationId, "quote");

    expect(designs.length).toBeGreaterThan(0);
    expect(choices[0]).toMatchObject({ id: own.id, kind: "template" });
    expect(choices.slice(1).map((choice) => choice.name)).toEqual(
      designs.map((design) => design.name),
    );
    const listed = await runAssistantTool(
      "list_templates",
      { type: "quote" },
      context,
    );
    if (!listed.ok) throw new Error("list_templates failed");
    const { choices: listedChoices } = listed.data as {
      choices: { id: string; kind: string; name: string; position: number }[];
    };
    expect(listedChoices.slice(0, 2)).toMatchObject([
      { id: own.id, position: 1 },
      { kind: "design", name: designs[0]?.name, position: 2 },
    ]);
  });

  test("given: a draft switched to the second choice, should: add that design once and use it", async () => {
    const { context, customer, product, workflow } = await setup();
    const drafted = await runAssistantTool(
      "draft_document",
      {
        customerId: customer.id,
        items: [{ productId: product.id, quantity: 1 }],
        workflowId: workflow.id,
      },
      context,
    );
    if (!drafted.ok) throw new Error(JSON.stringify(drafted.error));
    const draftId = (drafted.data as { draftId: string }).draftId;
    const second = (await templateChoices(context.organizationId, "quote"))[1];
    if (!second) throw new Error("no second choice");

    const revised = await runAssistantTool(
      "revise_draft",
      { draftId, templateId: second.id },
      context,
    );
    const again = await runAssistantTool(
      "revise_draft",
      { draftId, templateId: second.id },
      context,
    );

    expect(revised.ok).toEqual(true);
    expect(again.ok).toEqual(true);
    const created = await prisma.template.findMany({
      where: {
        name: second.name,
        organizationId: context.organizationId,
        type: "quote",
      },
    });
    expect(created).toHaveLength(1);
    const card = await buildDraftCard({ ...context, draftId });
    expect(card?.summary.template).toMatchObject({
      id: created[0]?.id,
      name: second.name,
    });
    // The card's picker offers the same list.
    expect(card?.templateOptions.map((option) => option.kind)).toContain(
      "design",
    );
  });
});
