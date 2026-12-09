import { beforeEach, describe, expect, test, vi } from "vitest";

import { action, loader } from "./$token";
import { action as payAction } from "./$token_.pay";
import { createPopulatedCustomer } from "~/features/customers/customers-factories.server";
import {
  sendDealDocument,
  startDeal,
} from "~/features/deals/deal-engine.server";
import type { DealLineItem } from "~/features/deals/deal-items";
import { createDealShareToken } from "~/features/deals/deal-share-link.server";
import { REPORT_PAYMENT_INTENT } from "~/features/deals/deals-constants";
import type { PaymentSettings } from "~/features/deals/payment-options";
import { WORKFLOW_SAMPLES } from "~/features/workflows/workflow-samples";
import { saveWorkflowWithStepsToDatabase } from "~/features/workflows/workflows-model.server";
import { resendHandlers } from "~/test/mocks/handlers/resend";
import { setupMockServerLifecycle } from "~/test/msw-test-utils";
import { setupUserWithOrgAndAddAsMember } from "~/test/server-test-utils";
import { createTestContextProvider } from "~/test/test-utils";
import { prisma } from "~/utils/database.server";
import { resetRateLimits } from "~/utils/rate-limit.server";
import { toFormData } from "~/utils/to-form-data";

vi.mock("~/features/templates/shared/utils/pdf-generator.server", () => ({
  generatePDF: vi.fn().mockResolvedValue(Buffer.from("mock-pdf-content")),
}));

setupMockServerLifecycle(...resendHandlers);

beforeEach(() => {
  resetRateLimits();
});

const pattern = "/d/:token";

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

const bankOnly: PaymentSettings = {
  bankAccountName: "Mascot N Momentz",
  bankAccountNumber: "0123456789",
  bankName: "GTBank",
  paymentOptions: ["bankTransfer"],
};

/**
 * A deal on the "Simple invoice" workflow whose invoice has been sent, so it
 * waits on its payment step.
 */
async function setupDealAwaitingPayment(payment?: PaymentSettings) {
  const { user, organization } = await setupUserWithOrgAndAddAsMember();
  const customer = await prisma.customer.create({
    data: createPopulatedCustomer({ organizationId: organization.id }),
  });
  const workflow = await saveWorkflowWithStepsToDatabase({
    description: "",
    name: "Simple invoice",
    organizationId: organization.id,
    payment,
    sampleKey: "simpleInvoice",
    steps: WORKFLOW_SAMPLES.simpleInvoice.map(({ stepName, ...settings }) => ({
      ...settings,
      name: stepName,
      templateId: null,
    })),
  });
  const business = { party: "business" as const, userId: user.id };
  const { result: deal } = await startDeal({
    actor: business,
    currency: "NGN",
    customerId: customer.id,
    items,
    organizationId: organization.id,
    title: "Surprise for Kemi",
    workflowId: workflow.id,
  });
  const document = await prisma.dealDocument.findFirstOrThrow({
    where: { dealId: deal.id },
  });
  await sendDealDocument({
    actor: business,
    dealId: deal.id,
    documentId: document.id,
    organizationId: organization.id,
  });
  const loaded = await prisma.deal.findUniqueOrThrow({
    include: { steps: { orderBy: { position: "asc" } } },
    where: { id: deal.id },
  });
  return {
    customer,
    deal: loaded,
    organization,
    paymentStep: loaded.steps[1],
    token: createDealShareToken(loaded),
    user,
    workflow,
  };
}

async function load(token: string) {
  const request = new Request(`http://localhost:3000/d/${token}`);
  const params = { token };
  return await loader({
    context: await createTestContextProvider({ params, pattern, request }),
    params,
    request,
    unstable_pattern: pattern,
  });
}

async function act(token: string, body: Record<string, string>) {
  const request = new Request(`http://localhost:3000/d/${token}`, {
    body: toFormData(body),
    headers: { "user-agent": "vitest", "x-forwarded-for": "198.51.100.7" },
    method: "POST",
  });
  const params = { token };
  return await action({
    context: await createTestContextProvider({ params, pattern, request }),
    params,
    request,
    unstable_pattern: pattern,
  });
}

describe("paying by bank transfer", () => {
  test("given: a workflow that only takes bank transfers, should: copy the account to the deal and show it instead of online payment", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_paystack");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_stripe");
    const { deal, paymentStep, token } =
      await setupDealAwaitingPayment(bankOnly);

    expect(deal).toMatchObject(bankOnly);
    const { data } = await load(token);

    expect(data.payment.providers).toEqual([]);
    expect(data.payment.bankTransfer).toEqual({
      accountName: "Mascot N Momentz",
      accountNumber: "0123456789",
      bankName: "GTBank",
      reference: "INV-0001",
      reportedAt: null,
      stepId: paymentStep?.id,
    });
    vi.unstubAllEnvs();
  });

  test("given: a provider the workflow doesn't offer, should: refuse to start an online payment", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_paystack");
    const { token } = await setupDealAwaitingPayment(bankOnly);
    const request = new Request(`http://localhost:3000/d/${token}/pay`, {
      body: toFormData({ provider: "paystack" }),
      method: "POST",
    });
    const params = { token };

    const result = await payAction({
      context: await createTestContextProvider({
        params,
        pattern: "/d/:token/pay",
        request,
      }),
      params,
      request,
      unstable_pattern: "/d/:token/pay",
    });

    expect(result.init?.status).toEqual(400);
    expect(result.data.url).toBeNull();
    vi.unstubAllEnvs();
  });

  test("given: a workflow saved before payment options, should: keep offering online payment", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_paystack");
    const { token } = await setupDealAwaitingPayment();

    const { data } = await load(token);

    expect(data.payment.providers).toContain("paystack");
    // Bank transfer is on, but there's no account to show yet.
    expect(data.payment.bankTransfer?.accountNumber).toEqual("");
    vi.unstubAllEnvs();
  });

  test("given: the customer says they've paid, should: tell the business once and remember it", async () => {
    const { organization, paymentStep, token, deal } =
      await setupDealAwaitingPayment(bankOnly);
    const body = {
      intent: REPORT_PAYMENT_INTENT,
      stepId: paymentStep?.id ?? "",
    };

    await act(token, body);
    await act(token, body);

    const events = await prisma.dealEvent.findMany({
      where: { dealId: deal.id, type: "paymentReported" },
    });
    expect(events).toHaveLength(1);
    expect(events[0]?.payload).toMatchObject({ amountMinor: 35_000_000 });
    const notifications = await prisma.notification.findMany({
      where: { organizationId: organization.id },
    });
    const reported = notifications.filter((notification) =>
      JSON.stringify(notification.content).includes("says they've paid"),
    );
    expect(reported).toHaveLength(1);
    expect(JSON.stringify(reported[0]?.content)).toContain("₦350,000.00");

    const { data } = await load(token);
    expect(data.payment.bankTransfer?.reportedAt).not.toBeNull();
    // Still the business's call: nothing is marked paid.
    const step = await prisma.dealStep.findUniqueOrThrow({
      where: { id: paymentStep?.id },
    });
    expect(step.paidAt).toBeNull();
  });
});
