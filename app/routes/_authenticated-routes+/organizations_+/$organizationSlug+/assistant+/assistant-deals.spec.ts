import { afterEach, describe, expect, test, vi } from "vitest";

import { action as confirmAction } from "./actions.$actionId.confirm";
import { action as chatAction } from "./chat";
import type { DocumentDraftResult } from "~/features/assistant/assistant-actions.server";
import { confirmAssistantAction } from "~/features/assistant/assistant-actions.server";
import type { AssistantToolContext } from "~/features/assistant/assistant-tool";
import { runAssistantTool } from "~/features/assistant/assistant-tools.server";
import type {
  AssistantEvent,
  DocumentCard,
} from "~/features/assistant/assistant-types";
import { createPopulatedCustomer } from "~/features/customers/customers-factories.server";
import { WORKFLOW_SAMPLES } from "~/features/workflows/workflow-samples";
import { saveWorkflowWithStepsToDatabase } from "~/features/workflows/workflows-model.server";
import { anthropicHandlers } from "~/test/mocks/handlers/anthropic";
import { auth0Handlers } from "~/test/mocks/handlers/auth0";
import { resendHandlers } from "~/test/mocks/handlers/resend";
import { readEmail } from "~/test/mocks/utils";
import { setupMockServerLifecycle } from "~/test/msw-test-utils";
import { setupUserWithOrgAndAddAsMember } from "~/test/server-test-utils";
import {
  createAuthenticatedRequest,
  createOrganizationMembershipTestContextProvider,
} from "~/test/test-utils";
import { prisma } from "~/utils/database.server";
import { toFormData } from "~/utils/to-form-data";

vi.mock("~/features/templates/shared/utils/pdf-generator.server", () => ({
  generatePDF: vi.fn().mockResolvedValue(Buffer.from("mock-pdf-content")),
}));

setupMockServerLifecycle(
  ...anthropicHandlers,
  ...auth0Handlers,
  ...resendHandlers,
);

vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
afterEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
});

const base = "/organizations/:organizationSlug/assistant";

async function setup() {
  const { user, organization } = await setupUserWithOrgAndAddAsMember();
  const customer = await prisma.customer.create({
    data: createPopulatedCustomer({
      name: "Adaeze Okafor",
      organizationId: organization.id,
    }),
  });
  const product = await prisma.product.create({
    data: {
      currency: "NGN",
      name: "Hall booking",
      organizationId: organization.id,
      unit: "day",
      unitPriceMinor: 85_000_000,
    },
  });
  // Invoice, payment, receipt, caution refund.
  const workflow = await saveWorkflowWithStepsToDatabase({
    description: "",
    name: "Short-let stay",
    organizationId: organization.id,
    sampleKey: "shortLetStay",
    steps: WORKFLOW_SAMPLES.shortLetStay.map(({ stepName, ...settings }) => ({
      ...settings,
      name: stepName,
      templateId: null,
    })),
  });
  const context: AssistantToolContext = {
    organizationId: organization.id,
    userId: user.id,
  };
  return { context, customer, organization, product, user, workflow };
}

type Setup = Awaited<ReturnType<typeof setup>>;

async function tool<T>(
  name: string,
  input: unknown,
  context: AssistantToolContext,
) {
  const result = await runAssistantTool(name, input, context);
  if (!result.ok) {
    throw new Error(`${name} failed: ${JSON.stringify(result.error)}`);
  }
  return result.data as T;
}

/** Drafts and confirms an invoice for 2 days: ₦1,700,000.00. */
async function issueInvoice(
  setupData: Setup,
  delivery: "email" | "download" = "email",
) {
  const draft = await tool<DocumentDraftResult>(
    "draft_document",
    {
      customerId: setupData.customer.id,
      items: [{ productId: setupData.product.id, quantity: 2 }],
      workflowId: setupData.workflow.id,
    },
    setupData.context,
  );
  const outcome = await confirmAssistantAction({
    ...setupData.context,
    actionId: draft.draftId,
    delivery,
    email: { appName: "CollectAm", replyTo: setupData.user.email },
    payloadHash: draft.payloadHash,
  });
  if (outcome.status !== "confirmed") throw new Error("Not confirmed");
  return outcome.result as {
    dealId: string;
    documentId: string;
    documentNumber: string;
    delivery: string;
    shareUrl: string | null;
  };
}

async function confirmRoute(
  setupData: Setup,
  actionId: string,
  payloadHash: string,
) {
  const url = `http://localhost:3000/organizations/${setupData.organization.slug}/assistant/actions/${actionId}/confirm`;
  const request = await createAuthenticatedRequest({
    formData: toFormData({ payloadHash }),
    url,
    user: setupData.user,
  });
  const params = { actionId, organizationSlug: setupData.organization.slug };
  const pattern = `${base}/actions/:actionId/confirm`;
  const response = (await confirmAction({
    context: await createOrganizationMembershipTestContextProvider({
      params,
      pattern,
      request,
    }),
    params,
    request,
    unstable_pattern: pattern,
  } as never)) as unknown as {
    data: Record<string, unknown>;
    init: ResponseInit | null;
  };
  return { body: response.data, status: response.init?.status ?? 200 };
}

async function chat(setupData: Setup, message: string) {
  const url = `http://localhost:3000/organizations/${setupData.organization.slug}/assistant/chat`;
  const authed = await createAuthenticatedRequest({
    method: "GET",
    url,
    user: setupData.user,
  });
  const request = new Request(url, {
    body: JSON.stringify({ message }),
    headers: {
      "Content-Type": "application/json",
      Cookie: authed.headers.get("Cookie") ?? "",
    },
    method: "POST",
  });
  const params = { organizationSlug: setupData.organization.slug };
  const pattern = `${base}/chat`;
  const response = (await chatAction({
    context: await createOrganizationMembershipTestContextProvider({
      params,
      pattern,
      request,
    }),
    params,
    request,
    unstable_pattern: pattern,
  } as never)) as Response;
  return (await response.text()).split("\n\n").flatMap((chunk) => {
    const line = chunk.split("\n").find((entry) => entry.startsWith("data: "));
    return line ? [JSON.parse(line.slice(6)) as AssistantEvent] : [];
  });
}

// Each test issues documents and sends emails, so allow more than the default
// 5s when the machine is busy.
describe("assistant deals and payments", { timeout: 20_000 }, () => {
  test("given: a sent invoice, should: list it as owed, and as overdue once past due", async () => {
    const setupData = await setup();
    const { dealId, documentId } = await issueInvoice(setupData);

    const owing = await tool<{
      deals: { id: string; owed: { amount: string; overdue: boolean } }[];
      totalOwed: { currency: string; amount: string }[];
    }>("list_deals", { owing: true }, setupData.context);
    await prisma.dealDocument.update({
      data: { dueAt: new Date("2020-01-01T12:00:00Z") },
      where: { id: documentId },
    });
    const later = await tool<{ deals: { owed: { overdue: boolean } }[] }>(
      "list_deals",
      { owing: true },
      setupData.context,
    );

    expect(owing).toMatchObject({
      deals: [
        {
          id: dealId,
          owed: {
            amount: "1700000.00",
            billedBy: "Invoice INV-0001",
            overdue: false,
          },
        },
      ],
      totalOwed: [{ amount: "1700000.00", currency: "NGN" }],
    });
    expect(later.deals[0]?.owed.overdue).toEqual(true);
  });

  test("given: a payment confirmed on its card, should: settle the step, send the receipt and clear what's owed", async () => {
    const setupData = await setup();
    const { dealId } = await issueInvoice(setupData);

    const prepared = await tool<{
      actionId: string;
      amount: string;
      method: string;
    }>(
      "record_payment",
      { dealId, method: "bankTransfer", reference: "TRF-889" },
      setupData.context,
    );
    const action = await prisma.assistantPendingAction.findUniqueOrThrow({
      where: { id: prepared.actionId },
    });
    const { body, status } = await confirmRoute(
      setupData,
      prepared.actionId,
      action.payloadHash,
    );
    const owing = await tool<{ deals: unknown[] }>(
      "list_deals",
      { owing: true },
      setupData.context,
    );

    expect(prepared).toMatchObject({
      amount: "1700000.00",
      method: "Bank transfer",
    });
    expect(status).toEqual(200);
    expect(body).toMatchObject({
      kind: "recordPayment",
      ok: true,
      receiptNumber: "RCP-0001",
    });
    expect(owing.deals).toEqual([]);
    const step = await prisma.dealStep.findFirstOrThrow({
      where: { dealId, kind: "payment" },
    });
    expect(step).toMatchObject({
      amountPaidMinor: 170_000_000,
      paymentMethod: "bankTransfer",
      paymentReference: "TRF-889",
      status: "done",
    });
    const event = await prisma.dealEvent.findFirstOrThrow({
      where: { dealId, type: "paymentRecorded" },
    });
    expect(event.via).toEqual("assistant");
    const email = await readEmail(setupData.customer.email);
    expect(email?.subject).toContain("Receipt RCP-0001");
  });

  test("given: a deal not waiting for a payment, should: refuse to prepare one", async () => {
    const setupData = await setup();
    const { dealId } = await issueInvoice(setupData);
    await prisma.deal.update({
      data: { status: "won" },
      where: { id: dealId },
    });

    const result = await runAssistantTool(
      "record_payment",
      { dealId, method: "cash" },
      setupData.context,
    );

    expect(result).toMatchObject({
      error: { code: "notAwaitingPayment" },
      ok: false,
    });
  });

  test("given: a payment card that went stale, should: refuse it and pay nothing twice", async () => {
    const setupData = await setup();
    const { dealId } = await issueInvoice(setupData);
    const first = await tool<{ actionId: string }>(
      "record_payment",
      { dealId, method: "cash" },
      setupData.context,
    );
    const second = await tool<{ actionId: string }>(
      "record_payment",
      { dealId, method: "cash" },
      setupData.context,
    );
    const [a, b] = await Promise.all(
      [first, second].map((entry) =>
        prisma.assistantPendingAction.findUniqueOrThrow({
          where: { id: entry.actionId },
        }),
      ),
    );

    await confirmRoute(setupData, first.actionId, a?.payloadHash ?? "");
    const stale = await confirmRoute(
      setupData,
      second.actionId,
      b?.payloadHash ?? "",
    );

    expect(stale).toEqual({
      body: { error: "notPaymentStep", ok: false },
      status: 409,
    });
    expect(await prisma.payment.count({ where: { dealId } })).toEqual(1);
  });

  test("given: a resend confirmed on its card, should: email the document again", async () => {
    const setupData = await setup();
    const { dealId } = await issueInvoice(setupData);

    const prepared = await tool<{ actionId: string; document: string }>(
      "resend_document",
      { dealId },
      setupData.context,
    );
    const action = await prisma.assistantPendingAction.findUniqueOrThrow({
      where: { id: prepared.actionId },
    });
    const { body } = await confirmRoute(
      setupData,
      prepared.actionId,
      action.payloadHash,
    );

    expect(prepared.document).toEqual("Invoice INV-0001");
    expect(body).toMatchObject({
      documentNumber: "INV-0001",
      kind: "resendDocument",
      ok: true,
    });
    expect(
      await prisma.dealEvent.findFirst({
        where: { dealId, type: "documentResent", via: "assistant" },
      }),
    ).not.toBeNull();
  });

  test("given: Issue & download, should: number and record the invoice without emailing it", async () => {
    const setupData = await setup();

    const result = await issueInvoice(setupData, "download");

    expect(result).toMatchObject({
      delivery: "download",
      documentNumber: "INV-0001",
      shareUrl: expect.stringContaining(`/d/${result.dealId}.`),
    });
    expect(
      await prisma.dealDocument.findUniqueOrThrow({
        where: { id: result.documentId },
      }),
    ).toMatchObject({ number: "INV-0001", status: "sent" });
    const event = await prisma.dealEvent.findFirstOrThrow({
      where: { dealId: result.dealId, type: "documentSent" },
    });
    expect(event.payload).toMatchObject({ delivery: "download" });
    expect(await readEmail(setupData.customer.email)).toBeNull();
  });

  test("given: a sent document, should: offer it for download with the customer's link", async () => {
    const setupData = await setup();
    const { dealId, documentId } = await issueInvoice(setupData);

    const card = await tool<DocumentCard>(
      "share_document",
      { dealId },
      setupData.context,
    );

    expect(card).toMatchObject({
      customer: { name: "Adaeze Okafor" },
      dealId,
      documentId,
      label: "Invoice",
      number: "INV-0001",
      shareUrl: expect.stringContaining(`/d/${dealId}.`),
      total: "1700000.00",
    });
  });

  test("given: chat requests about a deal, should: stream payment and share cards", async () => {
    const setupData = await setup();
    await issueInvoice(setupData);

    const payment = await chat(setupData, "Adaeze paid by transfer");
    const share = await chat(setupData, "Send me the PDF for Adaeze");

    expect(payment.find((event) => event.type === "action")).toMatchObject({
      card: {
        kind: "recordPayment",
        payment: { amount: "1700000.00", method: "bankTransfer" },
        status: "pending",
      },
    });
    expect(share.find((event) => event.type === "document")).toMatchObject({
      card: { number: "INV-0001" },
    });
  });
});
