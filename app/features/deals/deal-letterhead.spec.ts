import { describe, expect, test, vi } from "vitest";

import {
  recordDealPayment,
  sendDealDocument,
  startDeal,
} from "./deal-engine.server";
import type { DealLineItem } from "./deal-items";
import { renderDealDocument } from "./deal-rendering.server";
import { createPopulatedCustomer } from "~/features/customers/customers-factories.server";
import { DEFAULT_LETTERHEAD } from "~/features/documents/letterhead";
import { createTemplateFromStarterInDatabase } from "~/features/templates/shared/templates-library.server";
import { WORKFLOW_SAMPLES } from "~/features/workflows/workflow-samples";
import { saveWorkflowWithStepsToDatabase } from "~/features/workflows/workflows-model.server";
import { setupUserWithOrgAndAddAsMember } from "~/test/server-test-utils";
import { prisma } from "~/utils/database.server";

vi.mock("~/features/templates/shared/utils/pdf-generator.server", () => ({
  generatePDF: vi.fn().mockResolvedValue(Buffer.from("mock-pdf-content")),
}));

const items: DealLineItem[] = [
  {
    description: "",
    discountBps: 0,
    name: "Unforgettable Moment",
    productId: null,
    quantity: 1,
    taxRateBps: 0,
    unit: "package",
    unitPriceMinor: 35_000_000,
  },
];

async function setup() {
  const { organization, user } = await setupUserWithOrgAndAddAsMember();
  const customer = await prisma.customer.create({
    data: createPopulatedCustomer({ organizationId: organization.id }),
  });
  const workflow = await saveWorkflowWithStepsToDatabase({
    description: "",
    name: "Simple invoice",
    organizationId: organization.id,
    sampleKey: "simpleInvoice",
    steps: WORKFLOW_SAMPLES.simpleInvoice.map(({ stepName, ...settings }) => ({
      ...settings,
      name: stepName,
      templateId: null,
    })),
  });
  const actor = { party: "business" as const, userId: user.id };
  const { result: started } = await startDeal({
    actor,
    currency: "NGN",
    customerId: customer.id,
    items,
    organizationId: organization.id,
    title: "Surprise for Kemi",
    workflowId: workflow.id,
  });
  const target = { dealId: started.id, organizationId: organization.id };
  const steps = () =>
    prisma.dealStep.findMany({
      include: { document: true },
      orderBy: { position: "asc" },
      where: { dealId: started.id },
    });
  const saveLetterhead = (mainColor: string, displayName: string) =>
    prisma.letterhead.upsert({
      create: {
        ...DEFAULT_LETTERHEAD,
        displayName,
        mainColor,
        organizationId: organization.id,
      },
      update: { displayName, mainColor },
      where: { organizationId: organization.id },
    });
  return { actor, organization, saveLetterhead, steps, target };
}

const render = (documentId: string) =>
  renderDealDocument({ documentId, mode: "preview" }).then(
    (rendered) => rendered?.html ?? "",
  );

describe("documents with the letterhead", () => {
  test("given: no letterhead saved, should: draw the document as before", async () => {
    const { steps } = await setup();
    const invoice = (await steps())[0]?.document;
    if (!invoice) throw new Error("no invoice");

    const html = await render(invoice.id);

    expect(html).not.toContain("data-letterhead");
  });

  test("given: an invoice sent with one letterhead, should: keep it after the letterhead changes, while drafts use the new one", async () => {
    const { actor, saveLetterhead, steps, target } = await setup();
    await saveLetterhead("#c2185b", "Mascot Moments");
    const invoice = (await steps())[0]?.document;
    if (!invoice) throw new Error("no invoice");

    const draft = await render(invoice.id);
    // No template of its own yet: the built-in Professional one, with the band.
    expect(draft).toContain('data-letterhead="band"');
    expect(draft).toContain("Mascot Moments");

    await sendDealDocument({ ...target, actor, documentId: invoice.id });
    await saveLetterhead("#1e88e5", "Mascot Moments NG");

    const sent = await render(invoice.id);
    expect(sent).toContain("Mascot Moments");
    expect(sent).not.toContain("Mascot Moments NG");
    expect(sent).toContain("#c2185b");
    expect(sent).not.toContain("#1e88e5");
  });

  test("given: a paid invoice, should: stamp its receipt paid", async () => {
    const { actor, saveLetterhead, steps, target } = await setup();
    await saveLetterhead("#c2185b", "Mascot Moments");
    const [invoiceStep, paymentStep] = await steps();
    if (!invoiceStep?.document || !paymentStep) throw new Error("no steps");
    await sendDealDocument({
      ...target,
      actor,
      documentId: invoiceStep.document.id,
    });
    await recordDealPayment({
      ...target,
      actor,
      method: "bankTransfer",
      reference: "",
      stepId: paymentStep.id,
    });

    const receipt = (await steps()).find(
      (step) => step.kind === "receipt",
    )?.document;
    if (!receipt) throw new Error("no receipt");
    const html = await render(receipt.id);

    expect(html).toContain('data-letterhead="stamp"');
    expect(html).toContain("PAID");
  });

  test("given: a template that keeps its own header, should: leave the letterhead off", async () => {
    const { organization, saveLetterhead, steps } = await setup();
    await saveLetterhead("#c2185b", "Mascot Moments");
    await prisma.template.create({
      data: {
        colorPalette: ["#ffffff", "#000000"],
        globalStyles: {},
        isDefault: true,
        name: "Own header",
        organizationId: organization.id,
        sections: [],
        type: "invoice",
        usesLetterhead: false,
      },
    });
    const invoice = (await steps())[0]?.document;
    if (!invoice) throw new Error("no invoice");

    expect(await render(invoice.id)).not.toContain("data-letterhead");
  });

  test("given: a template that uses the letterhead, should: follow the letterhead when it changes", async () => {
    const { organization, saveLetterhead, steps } = await setup();
    await saveLetterhead("#c2185b", "Mascot Moments");
    const template = await createTemplateFromStarterInDatabase({
      makeDefault: true,
      name: "Our invoice",
      organizationId: organization.id,
      starterId: "invoice-professional",
      type: "invoice",
    });
    const saved = await prisma.template.findUniqueOrThrow({
      where: { id: template.id },
    });
    expect(saved.usesLetterhead).toEqual(true);
    const invoice = (await steps())[0]?.document;
    if (!invoice) throw new Error("no invoice");
    const before = await render(invoice.id);
    expect(before).toContain('data-letterhead="band"');
    expect(before).toContain("#c2185b");

    await saveLetterhead("#1e88e5", "Mascot Moments NG");

    const after = await render(invoice.id);
    expect(after).toContain("Mascot Moments NG");
    expect(after).toContain("#1e88e5");
    expect(after).not.toContain("#c2185b");
  });

  test("given: a template made before the letterhead, should: keep its own look", async () => {
    const { organization, saveLetterhead, steps } = await setup();
    await createTemplateFromStarterInDatabase({
      makeDefault: true,
      name: "Old invoice",
      organizationId: organization.id,
      starterId: "invoice-professional",
      type: "invoice",
    });
    await saveLetterhead("#c2185b", "Mascot Moments");
    const invoice = (await steps())[0]?.document;
    if (!invoice) throw new Error("no invoice");

    const html = await render(invoice.id);

    expect(html).not.toContain("data-letterhead");
    expect(html).not.toContain("#c2185b");
  });
});
