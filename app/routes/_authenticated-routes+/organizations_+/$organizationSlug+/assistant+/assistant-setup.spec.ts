import { afterEach, describe, expect, test, vi } from "vitest";

import { action as confirmAction } from "./actions.$actionId.confirm";
import { action as chatAction } from "./chat";
import { action as uploadAction } from "./documents";
import { action as deleteAction } from "./documents.$documentId";
import type { DocumentDraftResult } from "~/features/assistant/assistant-actions.server";
import type { AssistantToolContext } from "~/features/assistant/assistant-tool";
import { runAssistantTool } from "~/features/assistant/assistant-tools.server";
import type { AssistantEvent } from "~/features/assistant/assistant-types";
import { createPopulatedCustomer } from "~/features/customers/customers-factories.server";
import { anthropicHandlers } from "~/test/mocks/handlers/anthropic";
import { auth0Handlers } from "~/test/mocks/handlers/auth0";
import { resendHandlers } from "~/test/mocks/handlers/resend";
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
  const context: AssistantToolContext = {
    organizationId: organization.id,
    userId: user.id,
  };
  return { context, customer, organization, user };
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

/** Calls an assistant route as the member, and returns its data and status. */
async function callRoute(
  setupData: Setup,
  handler: (args: never) => Promise<unknown>,
  {
    path,
    pattern,
    params = {},
    body,
  }: {
    path: string;
    pattern: string;
    params?: Record<string, string>;
    body: FormData;
  },
) {
  const url = `http://localhost:3000/organizations/${setupData.organization.slug}/assistant${path}`;
  const request = await createAuthenticatedRequest({
    formData: body,
    url,
    user: setupData.user,
  });
  const allParams = {
    organizationSlug: setupData.organization.slug,
    ...params,
  };
  const response = (await handler({
    context: await createOrganizationMembershipTestContextProvider({
      params: allParams,
      pattern,
      request,
    }),
    params: allParams,
    request,
    unstable_pattern: pattern,
  } as never)) as { data: Record<string, unknown>; init: ResponseInit | null };
  return { body: response.data, status: response.init?.status ?? 200 };
}

async function confirm(setupData: Setup, actionId: string) {
  const action = await prisma.assistantPendingAction.findUniqueOrThrow({
    where: { id: actionId },
  });
  return await callRoute(setupData, confirmAction, {
    body: toFormData({ payloadHash: action.payloadHash }),
    params: { actionId },
    path: `/actions/${actionId}/confirm`,
    pattern: `${base}/actions/:actionId/confirm`,
  });
}

async function upload(setupData: Setup, file: File) {
  const form = new FormData();
  form.append("file", file);
  return await callRoute(setupData, uploadAction, {
    body: form,
    path: "/documents",
    pattern: `${base}/documents`,
  });
}

/** A one-page PDF per string, with that text on its page. */
function makePdf(pages: string[]) {
  const objects: string[] = [];
  const pageRefs = pages.map((_, index) => `${4 + index * 2} 0 R`);
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(
    `<< /Type /Pages /Kids [${pageRefs.join(" ")}] /Count ${pages.length} >>`,
  );
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  pages.forEach((text, index) => {
    const content = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${5 + index * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
    );
    objects.push(
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  });
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
    .join(
      "",
    )}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new File([pdf], "Terms and refunds.pdf", { type: "application/pdf" });
}

describe(
  "assistant templates, workflows and documents",
  { timeout: 20_000 },
  () => {
    test("given: templates created from designs, should: make only the first of a type the default", async () => {
      const setupData = await setup();
      const { designs } = await tool<{ designs: { designId: string }[] }>(
        "list_template_designs",
        { type: "receipt" },
        setupData.context,
      );

      const first = await tool<{
        template: { id: string; isDefault: boolean };
      }>(
        "create_template",
        { designId: designs[0]?.designId, type: "receipt" },
        setupData.context,
      );
      const second = await tool<{ template: { isDefault: boolean } }>(
        "create_template",
        { name: "Branded receipt", type: "receipt" },
        setupData.context,
      );

      expect(designs.length).toBeGreaterThan(0);
      expect(first.template.isDefault).toEqual(true);
      expect(second.template.isDefault).toEqual(false);
    });

    test("given: a new default confirmed on its card, should: switch the default and refuse it twice", async () => {
      const setupData = await setup();
      const { template: original } = await tool<{ template: { id: string } }>(
        "create_template",
        { type: "invoice" },
        setupData.context,
      );
      const { template: red } = await tool<{ template: { id: string } }>(
        "create_template",
        { name: "Red invoice", type: "invoice" },
        setupData.context,
      );

      const prepared = await tool<{
        actionId: string;
        replaces: string | null;
      }>("set_default_template", { templateId: red.id }, setupData.context);
      const { body } = await confirm(setupData, prepared.actionId);
      const again = await runAssistantTool(
        "set_default_template",
        { templateId: red.id },
        setupData.context,
      );

      expect(prepared.replaces).not.toBeNull();
      expect(body).toMatchObject({ kind: "setDefaultTemplate", ok: true });
      const templates = await prisma.template.findMany({
        select: { id: true, isDefault: true },
        where: { organizationId: setupData.organization.id },
      });
      expect(templates).toEqual(
        expect.arrayContaining([
          { id: original.id, isDefault: false },
          { id: red.id, isDefault: true },
        ]),
      );
      expect(again).toMatchObject({
        error: { code: "alreadyDefault" },
        ok: false,
      });
    });

    test("given: a Simple invoice workflow confirmed with no payment terms, should: create it and draft invoices with no due date", async () => {
      const setupData = await setup();
      const { samples } = await tool<{
        samples: { sampleKey: string; startsWith: string }[];
      }>("list_workflow_samples", {}, setupData.context);

      const prepared = await tool<{ actionId: string; steps: string[] }>(
        "create_workflow",
        { paymentTermsDays: null, sampleKey: "simpleInvoice" },
        setupData.context,
      );
      const { body } = await confirm(setupData, prepared.actionId);
      const workflowId = String(body.workflowId);
      const draft = await tool<DocumentDraftResult>(
        "draft_document",
        {
          customerId: setupData.customer.id,
          items: [{ name: "Mascot rental", quantity: 1, unitPrice: 350_000 }],
          workflowId,
        },
        setupData.context,
      );

      expect(samples).toContainEqual(
        expect.objectContaining({
          sampleKey: "simpleInvoice",
          startsWith: "invoice",
        }),
      );
      expect(prepared.steps).toEqual(["invoice", "payment", "receipt"]);
      expect(body).toMatchObject({
        kind: "createWorkflow",
        name: "Simple invoice",
        ok: true,
      });
      const steps = await prisma.workflowStep.findMany({
        orderBy: { position: "asc" },
        where: { workflowId },
      });
      expect(
        steps.map((step) => [step.kind, step.name, step.paymentTermsDays]),
      ).toEqual([
        ["document", "Invoice", null],
        ["payment", "Payment", null],
        ["receipt", "Receipt", null],
      ]);
      expect(draft).toMatchObject({
        document: { type: "invoice" },
        dueDate: null,
        totals: { total: "350000.00" },
      });
    });

    test("given: an uploaded PDF, should: keep its text by page and find passages in it", async () => {
      const setupData = await setup();

      const uploaded = await upload(
        setupData,
        makePdf([
          "Mascot rental is 350000 naira per day.",
          "Refunds are accepted within 7 days of the event.",
        ]),
      );
      const found = await tool<{
        results: {
          title: string;
          page: number | null;
          text: string;
          offset: number;
          documentId: string;
        }[];
      }>("search_documents", { query: "refund policy" }, setupData.context);
      const [best] = found.results;
      const read = await tool<{ text: string; nextOffset: number | null }>(
        "read_document",
        { documentId: best?.documentId, offset: 0 },
        setupData.context,
      );

      expect(uploaded).toMatchObject({
        body: { document: { title: "Terms and refunds" }, ok: true },
        status: 200,
      });
      expect(best).toMatchObject({
        page: 2,
        text: expect.stringContaining("Refunds are accepted within 7 days"),
        title: "Terms and refunds",
      });
      expect(read.text).toContain("[Page 1]");
      expect(read.nextOffset).toBeNull();
    });

    test("given: files it can't read, should: say why", async () => {
      const setupData = await setup();

      const image = await upload(
        setupData,
        new File(["not really an image"], "photo.png", { type: "image/png" }),
      );
      const empty = await upload(
        setupData,
        new File(["   "], "empty.txt", { type: "text/plain" }),
      );

      expect(image).toMatchObject({
        body: { error: "unsupportedType" },
        status: 400,
      });
      expect(empty).toMatchObject({ body: { error: "noText" }, status: 400 });
    });

    test("given: another organization's document, should: neither find nor delete it", async () => {
      const setupData = await setup();
      const other = await setup();
      const uploaded = await upload(
        setupData,
        new File(["Refunds within 7 days."], "refunds.txt", {
          type: "text/plain",
        }),
      );
      const documentId = String(
        (uploaded.body.document as { id: string } | undefined)?.id,
      );

      const theirSearch = await tool<{ results: unknown[] }>(
        "search_documents",
        { query: "refunds" },
        other.context,
      );
      const theirDelete = await callRoute(other, deleteAction, {
        body: new FormData(),
        params: { documentId },
        path: `/documents/${documentId}`,
        pattern: `${base}/documents/:documentId`,
      });
      const ownDelete = await callRoute(setupData, deleteAction, {
        body: new FormData(),
        params: { documentId },
        path: `/documents/${documentId}`,
        pattern: `${base}/documents/:documentId`,
      });

      expect(theirSearch.results).toEqual([]);
      expect(theirDelete.status).toEqual(404);
      expect(ownDelete).toMatchObject({ body: { ok: true }, status: 200 });
      expect(
        await prisma.businessDocument.count({ where: { id: documentId } }),
      ).toEqual(0);
    });

    test("given: a question about the business's terms, should: search the documents in a chat turn", async () => {
      const setupData = await setup();
      await upload(
        setupData,
        new File(["Refunds are accepted within 7 days."], "Refund policy.txt", {
          type: "text/plain",
        }),
      );
      const url = `http://localhost:3000/organizations/${setupData.organization.slug}/assistant/chat`;
      const authed = await createAuthenticatedRequest({
        method: "GET",
        url,
        user: setupData.user,
      });
      const request = new Request(url, {
        body: JSON.stringify({
          message: "What do my terms say about refunds?",
        }),
        headers: {
          "Content-Type": "application/json",
          Cookie: authed.headers.get("Cookie") ?? "",
        },
        method: "POST",
      });
      const params = { organizationSlug: setupData.organization.slug };
      const response = (await chatAction({
        context: await createOrganizationMembershipTestContextProvider({
          params,
          pattern: `${base}/chat`,
          request,
        }),
        params,
        request,
        unstable_pattern: `${base}/chat`,
      } as never)) as Response;
      const events = (await response.text()).split("\n\n").flatMap((chunk) => {
        const line = chunk
          .split("\n")
          .find((entry) => entry.startsWith("data: "));
        return line ? [JSON.parse(line.slice(6)) as AssistantEvent] : [];
      });

      expect(events).toContainEqual(
        expect.objectContaining({
          name: "search_documents",
          status: "done",
          type: "tool",
        }),
      );
      const reply = events
        .flatMap((event) => (event.type === "text" ? [event.text] : []))
        .join("");
      expect(reply).toContain('From "Refund policy"');
    });
  },
);
