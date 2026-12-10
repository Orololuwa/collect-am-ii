import { describe, expect, test, vi } from "vitest";

import {
  acceptDealDocument,
  recordDealPayment,
  sendDealDocument,
  startDeal,
} from "./deal-engine.server";
import type { DealLineItem } from "./deal-items";
import { createPopulatedCustomer } from "~/features/customers/customers-factories.server";
import { WORKFLOW_SAMPLES } from "~/features/workflows/workflow-samples";
import type { WorkflowStepInput } from "~/features/workflows/workflow-steps";
import { saveWorkflowWithStepsToDatabase } from "~/features/workflows/workflows-model.server";
import { setupUserWithOrgAndAddAsMember } from "~/test/server-test-utils";
import { prisma } from "~/utils/database.server";

vi.mock("~/features/templates/shared/utils/pdf-generator.server", () => ({
  generatePDF: vi.fn().mockResolvedValue(Buffer.from("mock-pdf-content")),
}));

const step = (overrides: Partial<WorkflowStepInput>): WorkflowStepInput => ({
  advanceMode: "manual",
  carryForward: "items",
  collectsCaution: false,
  depositPercentBps: null,
  documentType: null,
  dueBeforeEventHours: null,
  kind: "document",
  name: "Step",
  negotiable: false,
  paymentTermsDays: null,
  requestsPurchaseOrder: false,
  requiresAcceptance: false,
  templateId: null,
  termsId: null,
  validityDays: null,
  ...overrides,
});

/** Quote → 70% invoice → payment → balance (24 hours before) → payment → refund. */
function surpriseSteps({ collectsCaution }: { collectsCaution: boolean }) {
  return [
    step({ documentType: "quote", name: "Quote", requiresAcceptance: true }),
    step({
      advanceMode: "automatic",
      carryForward: "deposit",
      collectsCaution,
      depositPercentBps: 7000,
      documentType: "invoice",
      name: "Booking invoice",
      paymentTermsDays: 3,
    }),
    step({ kind: "payment", name: "Booking payment" }),
    step({
      carryForward: "balance",
      documentType: "invoice",
      dueBeforeEventHours: 24,
      name: "Balance invoice",
      paymentTermsDays: 1,
    }),
    step({ kind: "payment", name: "Balance payment" }),
    step({ kind: "cautionRefund", name: "Caution refund" }),
  ];
}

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
  {
    caution: true,
    description: "Refunded after the event",
    discountBps: 0,
    name: "Refundable security deposit",
    productId: null,
    quantity: 1,
    taxRateBps: 0,
    unit: "item",
    unitPriceMinor: 5_000_000,
  },
];

const eventAt = new Date("2027-01-16T18:30:00.000Z");

async function setup({
  collectsCaution,
  steps = surpriseSteps({ collectsCaution }),
}: {
  collectsCaution: boolean;
  steps?: WorkflowStepInput[];
}) {
  const { organization, user } = await setupUserWithOrgAndAddAsMember();
  const customer = await prisma.customer.create({
    data: createPopulatedCustomer({ organizationId: organization.id }),
  });
  const workflow = await saveWorkflowWithStepsToDatabase({
    description: "",
    name: "Surprise booking",
    organizationId: organization.id,
    sampleKey: null,
    steps,
  });
  const actor = { party: "business" as const, userId: user.id };
  const { result: started } = await startDeal({
    actor,
    currency: "NGN",
    customerId: customer.id,
    eventAt,
    items,
    organizationId: organization.id,
    title: "Surprise for Kemi",
    workflowId: workflow.id,
  });
  const target = { dealId: started.id, organizationId: organization.id };
  const load = () =>
    prisma.deal.findUniqueOrThrow({
      include: {
        steps: {
          include: {
            document: {
              include: { versions: { where: { state: "current" } } },
            },
          },
          orderBy: { position: "asc" },
        },
      },
      where: { id: started.id },
    });

  // Send and accept the quote; the 70% invoice goes out on its own.
  let deal = await load();
  const quote = deal.steps[0]?.document;
  if (!quote) throw new Error("no quote");
  await sendDealDocument({ ...target, actor, documentId: quote.id });
  await acceptDealDocument({
    ...target,
    acceptedByName: customer.name,
    actor,
    documentId: quote.id,
  });
  deal = await load();
  return { actor, deal, load, target };
}

const linesOf = (
  document: { versions: { items: unknown; totalMinor: number }[] } | null,
) => {
  const version = document?.versions[0];
  return {
    lines: ((version?.items ?? []) as DealLineItem[]).map((item) => ({
      caution: item.caution === true,
      name: item.name,
      unitPriceMinor: item.unitPriceMinor,
    })),
    totalMinor: version?.totalMinor,
  };
};

describe("deposits and cautions", () => {
  test("given: a 70% invoice that collects the caution, should: bill 70% of the sale plus the caution, then 30% on the balance", async () => {
    const { actor, deal, load, target } = await setup({
      collectsCaution: true,
    });

    expect(deal.eventAt).toEqual(eventAt);
    expect(deal.cautionSettleAfter).toEqual(eventAt);
    expect(linesOf(deal.steps[1]?.document ?? null)).toEqual({
      lines: [
        { caution: false, name: "Deposit (70%)", unitPriceMinor: 24_500_000 },
        {
          caution: true,
          name: "Refundable security deposit",
          unitPriceMinor: 5_000_000,
        },
      ],
      totalMinor: 29_500_000,
    });

    await recordDealPayment({
      ...target,
      actor,
      method: "bankTransfer",
      reference: "",
      stepId: deal.steps[2]?.id ?? "",
    });
    const afterDeposit = await load();
    const balance = afterDeposit.steps[3]?.document ?? null;
    expect(linesOf(balance)).toEqual({
      lines: [{ caution: false, name: "Balance", unitPriceMinor: 10_500_000 }],
      totalMinor: 10_500_000,
    });

    if (!balance) throw new Error("no balance invoice");
    await sendDealDocument({ ...target, actor, documentId: balance.id });
    const sent = await prisma.dealDocument.findUniqueOrThrow({
      where: { id: balance.id },
    });
    // 24 hours before the event.
    expect(sent.dueAt).toEqual(new Date("2027-01-15T18:30:00.000Z"));
  });

  test("given: a 70% invoice that doesn't collect the caution, should: put the caution on the balance as its own line", async () => {
    const { actor, deal, load, target } = await setup({
      collectsCaution: false,
    });

    expect(linesOf(deal.steps[1]?.document ?? null).totalMinor).toEqual(
      24_500_000,
    );
    await recordDealPayment({
      ...target,
      actor,
      method: "bankTransfer",
      reference: "",
      stepId: deal.steps[2]?.id ?? "",
    });
    const afterDeposit = await load();
    expect(linesOf(afterDeposit.steps[3]?.document ?? null)).toEqual({
      lines: [
        { caution: false, name: "Balance", unitPriceMinor: 10_500_000 },
        {
          caution: true,
          name: "Refundable security deposit",
          unitPriceMinor: 5_000_000,
        },
      ],
      totalMinor: 15_500_000,
    });
  });

  test("given: the fixed-package surprise booking sample, should: confirm, bill 70% with the caution, and send the balance due a day before the event", async () => {
    const steps = WORKFLOW_SAMPLES.surpriseBookingWithoutQuote.map(
      ({ stepName, ...settings }) => ({
        ...settings,
        name: stepName,
        templateId: null,
      }),
    );
    const { actor, deal, load, target } = await setup({
      collectsCaution: true,
      steps,
    });

    expect(deal.steps.map((current) => current.kind)).toEqual([
      "document",
      "document",
      "payment",
      "receipt",
      "document",
      "payment",
      "receipt",
      "cautionRefund",
    ]);
    expect(linesOf(deal.steps[1]?.document ?? null).totalMinor).toEqual(
      29_500_000,
    );

    await recordDealPayment({
      ...target,
      actor,
      method: "bankTransfer",
      reference: "",
      stepId: deal.steps[2]?.id ?? "",
    });
    const afterDeposit = await load();
    const balance = afterDeposit.steps[4]?.document;
    // Sent on its own after the receipt.
    expect(balance?.status).toEqual("sent");
    expect(linesOf(balance ?? null).totalMinor).toEqual(10_500_000);
    expect(balance?.dueAt).toEqual(new Date("2027-01-15T18:30:00.000Z"));
  });
});
