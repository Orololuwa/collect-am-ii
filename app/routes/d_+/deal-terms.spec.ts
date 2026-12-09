import { beforeEach, describe, expect, test, vi } from "vitest";

import { action, loader } from "./$token";
import { loader as termsPdfLoader } from "./$token_.documents.$documentId.terms";
import { createPopulatedCustomer } from "~/features/customers/customers-factories.server";
import { emailDealDocument } from "~/features/deals/deal-emails.server";
import {
  sendDealDocument,
  startDeal,
} from "~/features/deals/deal-engine.server";
import type { DealLineItem } from "~/features/deals/deal-items";
import { createDealShareToken } from "~/features/deals/deal-share-link.server";
import { ACCEPT_DOCUMENT_INTENT } from "~/features/deals/deals-constants";
import {
  createTerms,
  saveTermsVersion,
} from "~/features/terms/terms-model.server";
import { WORKFLOW_SAMPLES } from "~/features/workflows/workflow-samples";
import { saveWorkflowWithStepsToDatabase } from "~/features/workflows/workflows-model.server";
import { auth0Handlers } from "~/test/mocks/handlers/auth0";
import { resendHandlers } from "~/test/mocks/handlers/resend";
import { readEmail } from "~/test/mocks/utils";
import { setupMockServerLifecycle } from "~/test/msw-test-utils";
import { setupUserWithOrgAndAddAsMember } from "~/test/server-test-utils";
import { createTestContextProvider } from "~/test/test-utils";
import { prisma } from "~/utils/database.server";
import { resetRateLimits } from "~/utils/rate-limit.server";
import { toFormData } from "~/utils/to-form-data";

vi.mock("~/features/templates/shared/utils/pdf-generator.server", () => ({
  generatePDF: vi.fn().mockResolvedValue(Buffer.from("mock-pdf-content")),
}));

setupMockServerLifecycle(...auth0Handlers, ...resendHandlers);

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

const clauses = [
  { body: "A booking is confirmed once 70% is paid.", heading: "Booking" },
  { body: "₦50,000 is held and refunded after the event.", heading: "Deposit" },
];

/** A deal whose quote asks the customer to accept the booking terms, sent. */
async function setupQuoteWithTerms() {
  const { user, organization } = await setupUserWithOrgAndAddAsMember();
  const customer = await prisma.customer.create({
    data: createPopulatedCustomer({ organizationId: organization.id }),
  });
  const terms = await createTerms({
    clauses,
    keyPoints: "70% to book.",
    name: "Booking terms",
    organizationId: organization.id,
    userId: user.id,
  });
  const workflow = await saveWorkflowWithStepsToDatabase({
    description: "",
    name: "Event centre booking",
    organizationId: organization.id,
    sampleKey: "eventCentreBooking",
    steps: WORKFLOW_SAMPLES.eventCentreBooking.map(
      ({ stepName, ...settings }, index) => ({
        ...settings,
        name: stepName,
        templateId: null,
        termsId: index === 0 ? terms.id : null,
      }),
    ),
  });
  const { result: started } = await startDeal({
    actor: { party: "business", userId: user.id },
    currency: "NGN",
    customerId: customer.id,
    items,
    organizationId: organization.id,
    title: "Surprise for Kemi",
    workflowId: workflow.id,
  });
  // Editing the terms after the deal started doesn't change the deal.
  await saveTermsVersion({
    clauses: [...clauses, { body: "Changed later.", heading: "Later" }],
    keyPoints: "",
    name: "Booking terms",
    organizationId: organization.id,
    termsId: terms.id,
    userId: user.id,
  });
  const document = await prisma.dealDocument.findFirstOrThrow({
    where: { dealId: started.id },
  });
  await sendDealDocument({
    actor: { party: "business", userId: user.id },
    dealId: started.id,
    documentId: document.id,
    organizationId: organization.id,
  });
  const deal = await prisma.deal.findUniqueOrThrow({
    where: { id: started.id },
  });
  return {
    customer,
    deal,
    document,
    terms,
    token: createDealShareToken(deal),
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
    headers: { "user-agent": "vitest", "x-forwarded-for": "198.51.100.9" },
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

describe("terms in the deal room", () => {
  test("given: a quote with terms, should: show the version the deal started with and send it with the quote", async () => {
    const { customer, document, token } = await setupQuoteWithTerms();

    const emailed = await emailDealDocument({
      appName: "CollectAm",
      documentId: document.id,
    });
    const { data } = await load(token);
    const step = data.room.steps[0];

    expect(step?.terms).toMatchObject({
      acceptedAt: null,
      clauses,
      keyPoints: "70% to book.",
      name: "Booking terms",
      version: 1,
    });
    expect(emailed).toEqual(true);
    const email = await readEmail(customer.email);
    expect(email?.text).toContain("The terms and conditions are attached too");
  });

  test("given: an acceptance without ticking the terms, should: refuse it", async () => {
    const { document, token } = await setupQuoteWithTerms();
    const version = await prisma.dealDocumentVersion.findFirstOrThrow({
      where: { dealDocumentId: document.id, state: "current" },
    });

    await act(token, {
      acceptedByName: "Tolu Adeyemi",
      agree: "on",
      documentId: document.id,
      intent: ACCEPT_DOCUMENT_INTENT,
      versionId: version.id,
    });

    const saved = await prisma.dealDocument.findUniqueOrThrow({
      where: { id: document.id },
    });
    expect(saved.status).not.toEqual("accepted");
    expect(saved.termsAcceptedAt).toBeNull();
  });

  test("given: an acceptance with the terms ticked, should: record the version and email a stamped copy", async () => {
    const { customer, deal, document, token } = await setupQuoteWithTerms();
    const version = await prisma.dealDocumentVersion.findFirstOrThrow({
      where: { dealDocumentId: document.id, state: "current" },
    });

    await act(token, {
      acceptedByName: "Tolu Adeyemi",
      agree: "on",
      agreeTerms: "on",
      documentId: document.id,
      intent: ACCEPT_DOCUMENT_INTENT,
      versionId: version.id,
    });

    const saved = await prisma.dealDocument.findUniqueOrThrow({
      include: { termsVersion: true },
      where: { id: document.id },
    });
    expect(saved.status).toEqual("accepted");
    expect(saved.termsAcceptedAt).not.toBeNull();
    expect(saved.termsVersion?.version).toEqual(1);
    const event = await prisma.dealEvent.findFirstOrThrow({
      where: { dealId: deal.id, type: "termsAccepted" },
    });
    expect(event.payload).toMatchObject({
      acceptedByName: "Tolu Adeyemi",
      name: "Booking terms",
      version: 1,
    });
    expect(event.ip).toEqual("198.51.100.9");

    // Sent after the next document, so it's the last email they got.
    const sent = await readEmail(customer.email);
    expect(sent?.subject).toContain("Your accepted Booking terms");
    expect(sent?.text).toContain("Please find attached your copy");

    const pdfRequest = new Request(
      `http://localhost:3000/d/${token}/documents/${document.id}/terms`,
    );
    const params = { documentId: document.id, token };
    const pdf = await termsPdfLoader({
      context: await createTestContextProvider({
        params,
        pattern: "/d/:token/documents/:documentId/terms",
        request: pdfRequest,
      }),
      params,
      request: pdfRequest,
      unstable_pattern: "/d/:token/documents/:documentId/terms",
    });
    expect(pdf.headers.get("Content-Disposition")).toContain(
      "Booking terms (accepted).pdf",
    );
  });
});
