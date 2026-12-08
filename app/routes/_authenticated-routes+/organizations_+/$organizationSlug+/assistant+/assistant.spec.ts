import { describe, expect, test, vi } from "vitest";

import { action as confirmAction } from "./actions.$actionId.confirm";
import { loader as previewLoader } from "./actions.$actionId.preview";
import type { DocumentDraftResult } from "~/features/assistant/assistant-actions.server";
import { confirmAssistantAction } from "~/features/assistant/assistant-actions.server";
import type { AssistantToolContext } from "~/features/assistant/assistant-tool";
import {
  ASSISTANT_TOOLS,
  assistantToolDefinitions,
  runAssistantTool,
} from "~/features/assistant/assistant-tools.server";
import { createPopulatedCustomer } from "~/features/customers/customers-factories.server";
import { getTemplatesByType } from "~/features/templates/shared/templates";
import type { WorkflowSampleKey } from "~/features/workflows/workflow-samples";
import { WORKFLOW_SAMPLES } from "~/features/workflows/workflow-samples";
import { saveWorkflowWithStepsToDatabase } from "~/features/workflows/workflows-model.server";
import type { Organization, UserAccount } from "~/generated/client";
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

setupMockServerLifecycle(...auth0Handlers, ...resendHandlers);

const actionPattern =
  "/organizations/:organizationSlug/assistant/actions/:actionId";

async function setup(sampleKey: WorkflowSampleKey = "shortLetStay") {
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
  const workflow = await saveWorkflowWithStepsToDatabase({
    description: "",
    name: "Short-let stay",
    organizationId: organization.id,
    sampleKey,
    steps: WORKFLOW_SAMPLES[sampleKey].map(({ stepName, ...settings }) => ({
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

async function tool<T = Record<string, unknown>>(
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

async function draftInvoice(
  setupData: Setup,
  extra: Record<string, unknown> = {},
) {
  return await tool<DocumentDraftResult>(
    "draft_document",
    {
      customerId: setupData.customer.id,
      items: [{ productId: setupData.product.id, quantity: 2 }],
      workflowId: setupData.workflow.id,
      ...extra,
    },
    setupData.context,
  );
}

async function callRoute<T>(
  handler: (args: never) => Promise<T>,
  {
    user,
    organization,
    actionId,
    suffix,
    formData,
  }: {
    user: UserAccount;
    organization: Organization;
    actionId: string;
    suffix: "confirm" | "preview";
    formData?: Record<string, string>;
  },
) {
  const params = { actionId, organizationSlug: organization.slug };
  const url = `http://localhost:3000/organizations/${organization.slug}/assistant/actions/${actionId}/${suffix}`;
  const request = await createAuthenticatedRequest({
    formData: formData ? toFormData(formData) : undefined,
    method: formData ? "POST" : "GET",
    url,
    user,
  });
  const pattern = `${actionPattern}/${suffix}`;
  return await handler({
    context: await createOrganizationMembershipTestContextProvider({
      params,
      pattern,
      request,
    }),
    params,
    request,
    unstable_pattern: pattern,
  } as never);
}

async function confirm(
  setupData: Setup,
  actionId: string,
  payloadHash: string,
) {
  const response = (await callRoute(confirmAction, {
    ...setupData,
    actionId,
    formData: { payloadHash },
    suffix: "confirm",
  })) as unknown as {
    data: Record<string, unknown>;
    init: ResponseInit | null;
  };
  return { body: response.data, status: response.init?.status ?? 200 };
}

describe("assistant action layer", () => {
  test("given: every tool, should: describe its input as a JSON object schema", () => {
    const definitions = assistantToolDefinitions();

    expect(definitions.map((definition) => definition.name)).toEqual(
      ASSISTANT_TOOLS.map((entry) => entry.name),
    );
    for (const definition of definitions) {
      expect(definition.input_schema).toMatchObject({ type: "object" });
      expect(definition.description?.length).toBeGreaterThan(20);
      expect(definition.eager_input_streaming).toEqual(true);
      expect(definition.input_schema).not.toHaveProperty("$schema");
    }
  });

  test("given: lookups, should: find the customer, product and the workflow that starts with an invoice", async () => {
    const setupData = await setup();

    const { customers } = await tool<{ customers: { id: string }[] }>(
      "find_customers",
      { query: "adaeze" },
      setupData.context,
    );
    const { products } = await tool<{
      products: { id: string; unitPrice: string }[];
    }>("search_products", { query: "hall" }, setupData.context);
    const { workflows } = await tool<{
      workflows: { id: string; startsWith: string | null }[];
    }>("list_workflows", {}, setupData.context);

    expect(customers).toEqual([
      expect.objectContaining({ id: setupData.customer.id }),
    ]);
    expect(products).toEqual([
      expect.objectContaining({
        id: setupData.product.id,
        unitPrice: "850000.00",
      }),
    ]);
    expect(workflows).toEqual([
      expect.objectContaining({
        id: setupData.workflow.id,
        startsWith: "invoice",
      }),
    ]);
  });

  test("given: another organization's customer, should: not find or use them", async () => {
    const setupData = await setup();
    const other = await setup();

    const { customers } = await tool<{ customers: unknown[] }>(
      "find_customers",
      { query: "adaeze" },
      other.context,
    );
    const result = await runAssistantTool(
      "draft_document",
      {
        customerId: setupData.customer.id,
        items: [{ name: "Anything", quantity: 1, unitPrice: 10 }],
        workflowId: other.workflow.id,
      },
      other.context,
    );

    expect(customers).toHaveLength(1);
    expect(customers).not.toContainEqual(
      expect.objectContaining({ id: setupData.customer.id }),
    );
    expect(result).toMatchObject({
      error: { code: "customerNotFound" },
      ok: false,
    });
  });

  test("given: a draft, should: price it, explain the template and send nothing", async () => {
    const setupData = await setup();

    const draft = await draftInvoice(setupData);

    expect(draft).toMatchObject({
      currency: "NGN",
      customer: { id: setupData.customer.id, name: "Adaeze Okafor" },
      document: { label: "Invoice", type: "invoice" },
      lines: [
        {
          name: "Hall booking",
          quantity: 2,
          total: "1700000.00",
          unit: "day",
          unitPrice: "850000.00",
        },
      ],
      status: "awaitingConfirmation",
      template: {
        id: null,
        reason: "A built-in design; you have no invoice templates yet.",
      },
      title: "Invoice for Adaeze Okafor",
      totals: { total: "1700000.00" },
    });
    expect(draft.payloadHash).toMatch(/^[0-9a-f]{64}$/);
    expect(
      await prisma.deal.count({
        where: { organizationId: setupData.organization.id },
      }),
    ).toEqual(0);
  });

  test("given: invalid or incomplete input, should: return errors the model can act on", async () => {
    const setupData = await setup();

    const missingQuantity = await runAssistantTool(
      "draft_document",
      {
        customerId: setupData.customer.id,
        items: [{ productId: setupData.product.id }],
        workflowId: setupData.workflow.id,
      },
      setupData.context,
    );
    const noPrice = await runAssistantTool(
      "draft_document",
      {
        customerId: setupData.customer.id,
        items: [{ name: "Cleaning", quantity: 1 }],
        workflowId: setupData.workflow.id,
      },
      setupData.context,
    );
    const pastDue = await runAssistantTool(
      "draft_document",
      {
        customerId: setupData.customer.id,
        dueDate: "2000-01-01",
        items: [{ productId: setupData.product.id, quantity: 1 }],
        workflowId: setupData.workflow.id,
      },
      setupData.context,
    );

    expect(missingQuantity).toMatchObject({
      error: { code: "invalidInput" },
      ok: false,
    });
    expect(noPrice).toMatchObject({
      error: { code: "itemIncomplete", details: { index: 0 } },
      ok: false,
    });
    expect(pastDue).toMatchObject({
      error: { code: "dueDateInPast" },
      ok: false,
    });
  });

  test("given: templates, should: use the default, or the one picked, and say why", async () => {
    const setupData = await setup();
    const [design] = getTemplatesByType("invoice");
    if (!design) throw new Error("No built-in invoice design");
    const templateData = {
      colorPalette: design.colorPalette,
      globalStyles: design.globalStyles,
      organizationId: setupData.organization.id,
      sections: design.sections as never,
      type: "invoice" as const,
    };
    const fallback = await prisma.template.create({
      data: { ...templateData, isDefault: true, name: "Simple invoice" },
    });
    const red = await prisma.template.create({
      data: { ...templateData, name: "Red invoice" },
    });

    const byDefault = await draftInvoice(setupData);
    const picked = await draftInvoice(setupData, { templateId: red.id });
    const { templates } = await tool<{
      templates: { id: string; isDefault: boolean }[];
    }>("list_templates", { type: "invoice" }, setupData.context);

    expect(byDefault.template).toEqual({
      id: fallback.id,
      name: "Simple invoice",
      reason: "Your default invoice template.",
    });
    expect(picked.template).toEqual({
      id: red.id,
      name: "Red invoice",
      reason: "Picked for this draft.",
    });
    expect(templates).toEqual([
      expect.objectContaining({ id: fallback.id, isDefault: true }),
      expect.objectContaining({ id: red.id, isDefault: false }),
    ]);
  });

  test("given: a draft confirmed with its hash, should: start the deal, send the invoice and email the customer", async () => {
    const setupData = await setup();
    const draft = await draftInvoice(setupData, {
      dueDate: "2099-12-31",
      title: "Hall booking, 14 December",
    });

    const { body, status } = await confirm(
      setupData,
      draft.draftId,
      draft.payloadHash,
    );

    expect(status).toEqual(200);
    expect(body).toMatchObject({
      alreadyConfirmed: false,
      documentNumber: "INV-0001",
      documentType: "invoice",
      ok: true,
    });
    const deal = await prisma.deal.findUniqueOrThrow({
      include: {
        documents: true,
        events: { orderBy: { createdAt: "asc" } },
      },
      where: { id: String(body.dealId) },
    });
    expect(body.dealUrl).toEqual(
      `/organizations/${setupData.organization.slug}/deals/${deal.id}`,
    );
    expect(deal).toMatchObject({
      currency: "NGN",
      customerId: setupData.customer.id,
      title: "Hall booking, 14 December",
    });
    expect(deal.documents).toEqual([
      expect.objectContaining({
        dueAt: new Date("2099-12-31T12:00:00Z"),
        number: "INV-0001",
        status: "sent",
        type: "invoice",
      }),
    ]);
    expect(
      deal.events
        .filter((event) => event.actor === "business")
        .map((event) => [event.type, event.via]),
    ).toEqual([
      ["dealCreated", "assistant"],
      ["documentPrepared", "assistant"],
      ["documentSent", "assistant"],
    ]);
    const email = await readEmail(setupData.customer.email);
    expect(email?.subject).toContain("Invoice INV-0001");
  });

  test("given: a double click, should: send once and report the first result", async () => {
    const setupData = await setup();
    const draft = await draftInvoice(setupData);

    const first = await confirm(setupData, draft.draftId, draft.payloadHash);
    const second = await confirm(setupData, draft.draftId, draft.payloadHash);

    expect(second.status).toEqual(200);
    expect(second.body).toMatchObject({
      alreadyConfirmed: true,
      dealId: first.body.dealId,
      ok: true,
    });
    expect(
      await prisma.deal.count({
        where: { organizationId: setupData.organization.id },
      }),
    ).toEqual(1);
  });

  test("given: a draft revised after its card was shown, should: refuse the old Send and accept the new one", async () => {
    const setupData = await setup();
    const draft = await draftInvoice(setupData);

    const revised = await tool<DocumentDraftResult>(
      "revise_draft",
      {
        draftId: draft.draftId,
        items: [{ productId: setupData.product.id, quantity: 3 }],
      },
      setupData.context,
    );
    const stale = await confirm(setupData, draft.draftId, draft.payloadHash);
    const fresh = await confirm(setupData, draft.draftId, revised.payloadHash);

    expect(revised.draftId).toEqual(draft.draftId);
    expect(revised.totals.total).toEqual("2550000.00");
    expect(revised.payloadHash).not.toEqual(draft.payloadHash);
    expect(stale).toEqual({
      body: { error: "changed", ok: false },
      status: 409,
    });
    expect(fresh.body).toMatchObject({ ok: true });
  });

  test("given: an expired draft, should: refuse it", async () => {
    const setupData = await setup();
    const draft = await draftInvoice(setupData);
    await prisma.assistantPendingAction.update({
      data: { expiresAt: new Date(Date.now() - 1000) },
      where: { id: draft.draftId },
    });

    const result = await confirm(setupData, draft.draftId, draft.payloadHash);

    expect(result).toEqual({
      body: { error: "expired", ok: false },
      status: 410,
    });
    expect(
      await prisma.deal.count({
        where: { organizationId: setupData.organization.id },
      }),
    ).toEqual(0);
  });

  test("given: someone else's draft, should: act as if it doesn't exist", async () => {
    const setupData = await setup();
    const other = await setup();
    const draft = await draftInvoice(setupData);

    const otherUser = await confirmAssistantAction({
      actionId: draft.draftId,
      email: { appName: "Test", replyTo: "test@example.com" },
      organizationId: setupData.organization.id,
      payloadHash: draft.payloadHash,
      userId: other.user.id,
    });
    const otherOrganization = await confirm(
      other,
      draft.draftId,
      draft.payloadHash,
    );

    expect(otherUser).toEqual({ reason: "notFound", status: "refused" });
    expect(otherOrganization.status).toEqual(404);
  });

  test("given: the customer was archived after drafting, should: refuse and keep the draft pending", async () => {
    const setupData = await setup();
    const draft = await draftInvoice(setupData);
    await prisma.customer.update({
      data: { archivedAt: new Date() },
      where: { id: setupData.customer.id },
    });

    const result = await confirm(setupData, draft.draftId, draft.payloadHash);

    expect(result).toEqual({
      body: { error: "customerNotFound", ok: false },
      status: 409,
    });
    expect(
      await prisma.assistantPendingAction.findUniqueOrThrow({
        where: { id: draft.draftId },
      }),
    ).toMatchObject({ status: "pending" });
  });

  test("given: a pending draft, should: preview it as the customer would see it", async () => {
    const setupData = await setup();
    const draft = await draftInvoice(setupData);

    const response = (await callRoute(previewLoader, {
      ...setupData,
      actionId: draft.draftId,
      suffix: "preview",
    })) as Response;
    const html = await response.text();

    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(html).toContain("Adaeze Okafor");
    expect(html).toContain("Hall booking");
  });

  test("given: a customer or product named in the chat, should: add them to the organization", async () => {
    const setupData = await setup();

    const { customer } = await tool<{ customer: { id: string } }>(
      "create_customer",
      { email: "Tunde@Example.com", name: "Tunde Bakare" },
      setupData.context,
    );
    const duplicate = await runAssistantTool(
      "create_customer",
      { email: "tunde@example.com", name: "Tunde again" },
      setupData.context,
    );
    const { product } = await tool<{
      product: { unitPrice: string; taxPercent: number };
    }>(
      "create_product",
      {
        currency: "NGN",
        name: "Setup fee",
        taxPercent: 7.5,
        unitPrice: 50_000,
      },
      setupData.context,
    );

    expect(
      await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } }),
    ).toMatchObject({
      email: "tunde@example.com",
      organizationId: setupData.organization.id,
    });
    expect(duplicate).toMatchObject({
      error: {
        code: "customerExists",
        details: { customer: { id: customer.id } },
      },
      ok: false,
    });
    expect(product).toMatchObject({ taxPercent: 7.5, unitPrice: "50000.00" });
  });
});
