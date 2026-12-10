import { describe, expect, test, vi } from "vitest";

import { action as workflowAction } from "../../workflows+/$workflowId";
import { action as termsAction } from "./$termsId";
import { loader as pdfLoader } from "./$termsId_.versions.$versionId.pdf";
import { action as importAction } from "./import";
import { action as newAction } from "./new";
import { runAssistantTool } from "~/features/assistant/assistant-tools.server";
import {
  ARCHIVE_TERMS_INTENT,
  SAVE_TERMS_INTENT,
} from "~/features/terms/terms-constants";
import { createTerms } from "~/features/terms/terms-model.server";
import { SAVE_WORKFLOW_INTENT } from "~/features/workflows/workflows-constants";
import { saveWorkflowWithStepsToDatabase } from "~/features/workflows/workflows-model.server";
import type { UserAccount } from "~/generated/client";
import { auth0Handlers } from "~/test/mocks/handlers/auth0";
import { setupMockServerLifecycle } from "~/test/msw-test-utils";
import { setupUserWithOrgAndAddAsMember } from "~/test/server-test-utils";
import {
  createAuthenticatedRequest,
  createOrganizationMembershipTestContextProvider,
} from "~/test/test-utils";
import { prisma } from "~/utils/database.server";

vi.mock("~/features/templates/shared/utils/pdf-generator.server", () => ({
  generatePDF: vi.fn().mockResolvedValue(Buffer.from("mock-pdf-content")),
}));

setupMockServerLifecycle(...auth0Handlers);

async function callRoute<T>({
  handler,
  pattern,
  params,
  path,
  user,
  formData,
}: {
  handler: (args: never) => Promise<T>;
  pattern: string;
  params: Record<string, string>;
  path: string;
  user: UserAccount;
  formData?: FormData;
}) {
  const request = await createAuthenticatedRequest({
    formData,
    method: formData ? "POST" : "GET",
    url: `http://localhost:3000${path}`,
    user,
  });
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

function termsForm(fields: {
  name: string;
  keyPoints?: string;
  clauses: { heading: string; body: string }[];
  intent?: string;
}) {
  const formData = new FormData();
  formData.set("intent", fields.intent ?? SAVE_TERMS_INTENT);
  formData.set("name", fields.name);
  formData.set("keyPoints", fields.keyPoints ?? "");
  formData.set("clauses", JSON.stringify(fields.clauses));
  return formData;
}

const clauses = [
  { body: "A booking is confirmed once 70% is paid.", heading: "Booking" },
  { body: "₦50,000 is held and refunded after the event.", heading: "Deposit" },
];

describe("terms routes", () => {
  test("given: new terms, should: save them as version 1 and open them", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();

    const response = (await callRoute({
      formData: termsForm({
        clauses,
        keyPoints: "70% to book.",
        name: "Booking terms",
      }),
      handler: newAction,
      params: { organizationSlug: organization.slug },
      path: `/organizations/${organization.slug}/documents/terms/new`,
      pattern: "/organizations/:organizationSlug/documents/terms/new",
      user,
    })) as Response;

    const terms = await prisma.terms.findFirstOrThrow({
      include: { versions: true },
      where: { organizationId: organization.id },
    });
    expect(response.status).toEqual(302);
    expect(response.headers.get("Location")).toEqual(
      `/organizations/${organization.slug}/documents/terms/${terms.id}`,
    );
    expect(terms.versions).toHaveLength(1);
    expect(terms.versions[0]).toMatchObject({
      clauses,
      keyPoints: "70% to book.",
      version: 1,
    });
  });

  test("given: no clauses, should: refuse to save", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();

    const result = (await callRoute({
      formData: termsForm({
        clauses: [{ body: "", heading: "" }],
        name: "Empty",
      }),
      handler: newAction,
      params: { organizationSlug: organization.slug },
      path: `/organizations/${organization.slug}/documents/terms/new`,
      pattern: "/organizations/:organizationSlug/documents/terms/new",
      user,
    })) as { data: { errors: string[] }; init: { status: number } };

    expect(result.init.status).toEqual(400);
    expect(result.data.errors).toContain("terms:editor.errors.noClauses");
  });

  test("given: a save, should: add a version only when the wording changed", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();
    const terms = await createTerms({
      clauses,
      keyPoints: "",
      name: "Booking terms",
      organizationId: organization.id,
      userId: user.id,
    });
    const params = { organizationSlug: organization.slug, termsId: terms.id };
    const path = `/organizations/${organization.slug}/documents/terms/${terms.id}`;
    const pattern = "/organizations/:organizationSlug/documents/terms/:termsId";

    await callRoute({
      formData: termsForm({ clauses, name: "Renamed terms" }),
      handler: termsAction,
      params,
      path,
      pattern,
      user,
    });
    await callRoute({
      formData: termsForm({
        clauses: [
          ...clauses,
          { body: "Night surprises cost extra.", heading: "Night" },
        ],
        name: "Renamed terms",
      }),
      handler: termsAction,
      params,
      path,
      pattern,
      user,
    });

    const saved = await prisma.terms.findUniqueOrThrow({
      include: { versions: { orderBy: { version: "asc" } } },
      where: { id: terms.id },
    });
    expect(saved.name).toEqual("Renamed terms");
    expect(saved.versions.map((version) => version.version)).toEqual([1, 2]);
  });

  test("given: terms archived, should: take them off workflow steps", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();
    const terms = await createTerms({
      clauses,
      keyPoints: "",
      name: "Booking terms",
      organizationId: organization.id,
      userId: user.id,
    });
    const workflow = await saveWorkflowWithStepsToDatabase({
      description: "",
      name: "Booking",
      organizationId: organization.id,
      sampleKey: null,
      steps: [
        {
          advanceMode: "manual",
          carryForward: "items",
          depositPercentBps: null,
          documentType: "quote",
          kind: "document",
          name: "Quote",
          negotiable: false,
          paymentTermsDays: null,
          requestsPurchaseOrder: false,
          requiresAcceptance: true,
          templateId: null,
          termsId: terms.id,
          validityDays: 7,
          dueBeforeEventHours: null,
          collectsCaution: false,
        },
      ],
    });

    await callRoute({
      formData: termsForm({ clauses, intent: ARCHIVE_TERMS_INTENT, name: "x" }),
      handler: termsAction,
      params: { organizationSlug: organization.slug, termsId: terms.id },
      path: `/organizations/${organization.slug}/documents/terms/${terms.id}`,
      pattern: "/organizations/:organizationSlug/documents/terms/:termsId",
      user,
    });

    const step = await prisma.workflowStep.findFirstOrThrow({
      where: { workflowId: workflow.id },
    });
    expect(step.termsId).toBeNull();
  });

  test("given: another organization's terms version, should: not serve its PDF", async () => {
    const { organization: owner, user: ownerUser } =
      await setupUserWithOrgAndAddAsMember();
    const terms = await createTerms({
      clauses,
      keyPoints: "",
      name: "Booking terms",
      organizationId: owner.id,
      userId: ownerUser.id,
    });
    const { organization, user } = await setupUserWithOrgAndAddAsMember();
    const params = {
      organizationSlug: organization.slug,
      termsId: terms.id,
      versionId: terms.versions[0]?.id ?? "",
    };

    await expect(
      callRoute({
        handler: pdfLoader,
        params,
        path: `/organizations/${organization.slug}/documents/terms/${terms.id}/versions/${params.versionId}/pdf`,
        pattern:
          "/organizations/:organizationSlug/documents/terms/:termsId/versions/:versionId/pdf",
        user,
      }),
    ).rejects.toMatchObject({ init: { status: 404 } });
  });

  test("given: a workflow step with another organization's terms, should: refuse to save", async () => {
    const { organization: other, user: otherUser } =
      await setupUserWithOrgAndAddAsMember();
    const foreign = await createTerms({
      clauses,
      keyPoints: "",
      name: "Not yours",
      organizationId: other.id,
      userId: otherUser.id,
    });
    const { organization, user } = await setupUserWithOrgAndAddAsMember();
    const workflow = await saveWorkflowWithStepsToDatabase({
      description: "",
      name: "Booking",
      organizationId: organization.id,
      sampleKey: "simpleInvoice",
      steps: [],
    });
    const formData = new FormData();
    formData.set("intent", SAVE_WORKFLOW_INTENT);
    formData.set("name", "Booking");
    formData.set(
      "steps",
      JSON.stringify([
        {
          advanceMode: "manual",
          carryForward: "items",
          depositPercentBps: null,
          documentType: "quote",
          kind: "document",
          name: "Quote",
          negotiable: false,
          paymentTermsDays: null,
          requestsPurchaseOrder: false,
          requiresAcceptance: true,
          templateId: null,
          termsId: foreign.id,
          validityDays: 7,
        },
      ]),
    );

    const result = await callRoute({
      formData,
      handler: workflowAction,
      params: { organizationSlug: organization.slug, workflowId: workflow.id },
      path: `/organizations/${organization.slug}/workflows/${workflow.id}`,
      pattern: "/organizations/:organizationSlug/workflows/:workflowId",
      user,
    });

    expect(result).toMatchObject({
      data: { issues: [{ code: "termsNotFound", stepIndex: 0 }] },
    });
  });

  test("given: terms from the assistant, should: save every clause as given", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();

    const result = await runAssistantTool(
      "create_terms",
      { clauses, name: "Booking terms" },
      { organizationId: organization.id, userId: user.id },
    );

    expect(result.ok).toEqual(true);
    const version = await prisma.termsVersion.findFirstOrThrow({
      where: { terms: { organizationId: organization.id } },
    });
    expect(version.clauses).toEqual(clauses);
    const listed = await runAssistantTool(
      "list_terms",
      {},
      { organizationId: organization.id, userId: user.id },
    );
    expect(listed).toMatchObject({
      data: { terms: [{ clauses: 2, name: "Booking terms", version: 1 }] },
      ok: true,
    });
  });

  test("given: an uploaded terms document, should: read its clauses without saving anything", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();
    const formData = new FormData();
    formData.set(
      "file",
      new File(
        [
          "Booking terms\nKey points\n• 70% to book.\n1. Booking\nA booking is confirmed once\n70% is paid.\n2. Deposit\n₦50,000 is held.\nCustomer acceptance\nSign here",
        ],
        "terms.txt",
        { type: "text/plain" },
      ),
    );

    const result = (await callRoute({
      formData,
      handler: importAction,
      params: { organizationSlug: organization.slug },
      path: `/organizations/${organization.slug}/documents/terms/import`,
      pattern: "/organizations/:organizationSlug/documents/terms/import",
      user,
    })) as { data: { ok: boolean; draft?: unknown } };

    expect(result.data).toMatchObject({
      draft: {
        clauses: [
          {
            body: "A booking is confirmed once 70% is paid.",
            heading: "Booking",
          },
          { body: "₦50,000 is held.", heading: "Deposit" },
        ],
        fileName: "terms.txt",
        keyPoints: "• 70% to book.",
        leftOutAcceptance: true,
        name: "Booking terms",
      },
      ok: true,
    });
    expect(
      await prisma.terms.count({ where: { organizationId: organization.id } }),
    ).toEqual(0);
  });

  test("given: a file that isn't PDF or text, should: say so", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();
    const formData = new FormData();
    formData.set(
      "file",
      new File(["PK"], "terms.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );

    const result = (await callRoute({
      formData,
      handler: importAction,
      params: { organizationSlug: organization.slug },
      path: `/organizations/${organization.slug}/documents/terms/import`,
      pattern: "/organizations/:organizationSlug/documents/terms/import",
      user,
    })) as { data: { ok: boolean; error?: string } };

    expect(result.data).toEqual({ error: "unsupportedType", ok: false });
  });
});
