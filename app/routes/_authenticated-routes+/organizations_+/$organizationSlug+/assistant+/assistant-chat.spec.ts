import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, test, vi } from "vitest";

import { action as templateAction } from "./actions.$actionId.template";
import { action as chatAction } from "./chat";
import { loader as historyLoader } from "./conversations.$conversationId";
import { confirmAssistantAction } from "~/features/assistant/assistant-actions.server";
import { loadHistory } from "~/features/assistant/assistant-conversations.server";
import type {
  AssistantEvent,
  ChatItem,
  DraftCard,
} from "~/features/assistant/assistant-types";
import { createPopulatedCustomer } from "~/features/customers/customers-factories.server";
import { getTemplatesByType } from "~/features/templates/shared/templates";
import { WORKFLOW_SAMPLES } from "~/features/workflows/workflow-samples";
import { saveWorkflowWithStepsToDatabase } from "~/features/workflows/workflows-model.server";
import type { Organization, UserAccount } from "~/generated/client";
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

const server = setupMockServerLifecycle(
  ...anthropicHandlers,
  ...auth0Handlers,
  ...resendHandlers,
);

vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
afterEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.stubEnv("ASSISTANT_DAILY_MESSAGE_LIMIT", undefined as unknown as string);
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
  await prisma.product.create({
    data: {
      currency: "NGN",
      name: "Hall booking",
      organizationId: organization.id,
      unit: "day",
      unitPriceMinor: 85_000_000,
    },
  });
  await saveWorkflowWithStepsToDatabase({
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
  return { customer, organization, user };
}

type Setup = Awaited<ReturnType<typeof setup>>;

async function membershipArgs({
  user,
  organization,
  path,
  pattern,
  params = {},
  request,
}: {
  user: UserAccount;
  organization: Organization;
  path: string;
  pattern: string;
  params?: Record<string, string>;
  request?: Request;
}) {
  const allParams = { organizationSlug: organization.slug, ...params };
  const url = `http://localhost:3000/organizations/${organization.slug}/assistant${path}`;
  const authed =
    request ?? (await createAuthenticatedRequest({ method: "GET", url, user }));
  return {
    context: await createOrganizationMembershipTestContextProvider({
      params: allParams,
      pattern,
      request: authed,
    }),
    params: allParams,
    request: authed,
    unstable_pattern: pattern,
  } as never;
}

/** Posts a chat message and collects the streamed events. */
async function chat(
  setupData: Pick<Setup, "user" | "organization">,
  body: Record<string, unknown>,
) {
  const url = `http://localhost:3000/organizations/${setupData.organization.slug}/assistant/chat`;
  const authed = await createAuthenticatedRequest({
    method: "GET",
    url,
    user: setupData.user,
  });
  const request = new Request(url, {
    body: JSON.stringify(body),
    headers: {
      Cookie: authed.headers.get("Cookie") ?? "",
      "Content-Type": "application/json",
    },
    method: "POST",
  });
  const response = await chatAction(
    await membershipArgs({
      ...setupData,
      path: "/chat",
      pattern: `${base}/chat`,
      request,
    }),
  );
  if (!(response instanceof Response)) {
    const result = response as unknown as {
      data: Record<string, unknown>;
      init: ResponseInit | null;
    };
    return {
      body: result.data,
      events: [],
      status: result.init?.status ?? 200,
    };
  }
  const text = await response.text();
  const events = text.split("\n\n").flatMap((chunk) => {
    const line = chunk.split("\n").find((entry) => entry.startsWith("data: "));
    return line ? [JSON.parse(line.slice(6)) as AssistantEvent] : [];
  });
  return { body: null, events, status: response.status };
}

function eventsOf<T extends AssistantEvent["type"]>(
  events: AssistantEvent[],
  type: T,
) {
  return events.filter(
    (event): event is Extract<AssistantEvent, { type: T }> =>
      event.type === type,
  );
}

async function loadItems(setupData: Setup, conversationId: string) {
  const result = (await historyLoader(
    await membershipArgs({
      ...setupData,
      params: { conversationId },
      path: `/conversations/${conversationId}`,
      pattern: `${base}/conversations/:conversationId`,
    }),
  )) as unknown as { data: { items: ChatItem[] } };
  return result.data.items;
}

// Each test runs whole chat turns (several model rounds, emails), so allow more
// than the default 5s when the machine is busy.
describe("assistant chat", { timeout: 20_000 }, () => {
  test("given: a request for an invoice, should: stream tool activity, a draft card and the reply, and save it all", async () => {
    const setupData = await setup();

    const { events, status } = await chat(setupData, {
      message: "Invoice Adaeze for 2 days of hall booking",
    });

    expect(status).toEqual(200);
    const [started] = eventsOf(events, "conversation");
    expect(started?.title).toEqual("Invoice Adaeze for 2 days of hall booking");
    expect(
      eventsOf(events, "tool")
        .filter((event) => event.status !== "running")
        .map((event) => [event.name, event.status]),
    ).toEqual([
      ["list_workflows", "done"],
      ["search_products", "done"],
      ["find_customers", "done"],
      ["draft_document", "done"],
    ]);
    const [draft] = eventsOf(events, "draft");
    expect(draft?.card).toMatchObject({
      status: "pending",
      summary: {
        customer: { name: "Adaeze Okafor" },
        document: { type: "invoice" },
        totals: { total: "1700000.00" },
      },
    });
    const reply = eventsOf(events, "text")
      .map((event) => event.text)
      .join("");
    expect(reply).toContain("I drafted the invoice for Adaeze Okafor");
    expect(events.at(-1)).toEqual({ type: "done" });

    const conversationId = started?.id ?? "";
    expect(
      await prisma.assistantMessage.count({ where: { conversationId } }),
    ).toEqual(6);
    const usage = await prisma.assistantUsage.findMany({
      where: { conversationId },
    });
    expect(usage).toHaveLength(3);
    // Claude Haiku 5.5: 1,200 input × $0.10 + 180 output × $0.50 + 4,800
    // cached × $0.01 per million tokens.
    expect(usage[0]).toMatchObject({
      costMicros: 120 + 90 + 48,
      model: "claude-haiku-5-5",
    });
    expect(
      await prisma.deal.count({
        where: { organizationId: setupData.organization.id },
      }),
    ).toEqual(0);
  });

  test("given: a stored conversation, should: replay it as chat items with a live draft card", async () => {
    const setupData = await setup();
    const { events } = await chat(setupData, {
      message: "Invoice Adaeze for 1 day",
    });
    const conversationId = eventsOf(events, "conversation")[0]?.id ?? "";
    const card = eventsOf(events, "draft")[0]?.card as DraftCard;

    await confirmAssistantAction({
      actionId: card.draftId,
      email: { appName: "CollectAm", replyTo: setupData.user.email },
      organizationId: setupData.organization.id,
      payloadHash: card.payloadHash,
      userId: setupData.user.id,
    });
    const items = await loadItems(setupData, conversationId);

    expect(items.map((item) => item.kind)).toEqual([
      "user",
      "assistant",
      "tool",
      "tool",
      "tool",
      "tool",
      "draft",
      "assistant",
    ]);
    expect(items.find((item) => item.kind === "draft")).toMatchObject({
      card: { sent: { documentNumber: "INV-0001" }, status: "sent" },
    });
  });

  test("given: a draft sent from its card, should: tell the model at the start of the next message", async () => {
    const setupData = await setup();
    const { events } = await chat(setupData, { message: "Invoice Adaeze" });
    const conversationId = eventsOf(events, "conversation")[0]?.id ?? "";
    const card = eventsOf(events, "draft")[0]?.card as DraftCard;
    await confirmAssistantAction({
      actionId: card.draftId,
      email: { appName: "CollectAm", replyTo: setupData.user.email },
      organizationId: setupData.organization.id,
      payloadHash: card.payloadHash,
      userId: setupData.user.id,
    });

    await chat(setupData, { conversationId, message: "Thanks" });

    const thanks = await prisma.assistantMessage.findFirstOrThrow({
      where: { conversationId, text: "Thanks" },
    });
    expect(thanks.content).toEqual([
      {
        text: expect.stringMatching(
          /^\[CollectAm update\] The member pressed Send on draft .+ sent to the customer as INV-0001\.$/,
        ),
        type: "text",
      },
      { text: "Thanks", type: "text" },
    ]);
    expect(
      await prisma.assistantConversation.findUniqueOrThrow({
        where: { id: conversationId },
      }),
    ).toMatchObject({ pendingNotes: [] });
  });

  test("given: the page the member is on, should: describe it, but only within their organization", async () => {
    const setupData = await setup();
    const other = await setup();

    const { events } = await chat(setupData, {
      context: { id: setupData.customer.id, type: "customer" },
      message: "Invoice this customer",
    });
    const conversationId = eventsOf(events, "conversation")[0]?.id ?? "";
    const { events: otherEvents } = await chat(other, {
      context: { id: setupData.customer.id, type: "customer" },
      message: "Invoice this customer",
    });
    const otherConversationId =
      eventsOf(otherEvents, "conversation")[0]?.id ?? "";

    const [mine] = await prisma.assistantMessage.findMany({
      orderBy: { sequence: "asc" },
      take: 1,
      where: { conversationId },
    });
    const [theirs] = await prisma.assistantMessage.findMany({
      orderBy: { sequence: "asc" },
      take: 1,
      where: { conversationId: otherConversationId },
    });
    expect(mine?.content).toEqual([
      {
        text: expect.stringContaining(
          '[Page context] The member is viewing the customer "Adaeze Okafor"',
        ),
        type: "text",
      },
      { text: "Invoice this customer", type: "text" },
    ]);
    expect(theirs?.content).toEqual([
      { text: "Invoice this customer", type: "text" },
    ]);
  });

  test("given: the daily limit is used up, should: refuse more messages", async () => {
    vi.stubEnv("ASSISTANT_DAILY_MESSAGE_LIMIT", "1");
    const setupData = await setup();

    const first = await chat(setupData, {
      message: "Which templates do I have?",
    });
    const second = await chat(setupData, { message: "And workflows?" });

    expect(first.status).toEqual(200);
    expect(second).toMatchObject({
      body: { error: "dailyLimit", limit: 1 },
      status: 429,
    });
  });

  test("given: no API key, should: say the assistant isn't set up", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const setupData = await setup();

    const result = await chat(setupData, { message: "Hello" });

    expect(result).toMatchObject({
      body: { error: "notConfigured" },
      status: 503,
    });
  });

  test("given: someone else's conversation, should: not continue it", async () => {
    const setupData = await setup();
    const other = await setup();
    const { events } = await chat(setupData, { message: "Hello templates" });
    const conversationId = eventsOf(events, "conversation")[0]?.id ?? "";

    const result = await chat(other, { conversationId, message: "Hi" });

    expect(result).toMatchObject({
      body: { error: "conversationNotFound" },
      status: 404,
    });
  });

  test("given: the default model, should: ask Claude Haiku 5.5 without a server-side fallback", async () => {
    const setupData = await setup();
    const requests: { body: Record<string, unknown>; beta: string | null }[] =
      [];
    const listener = async ({ request }: { request: Request }) => {
      if (!request.url.startsWith("https://api.anthropic.com/")) return;
      requests.push({
        beta: request.headers.get("anthropic-beta"),
        body: (await request.clone().json()) as Record<string, unknown>,
      });
    };
    server.events.on("request:start", listener);

    await chat(setupData, { message: "Which templates do I have?" });
    server.events.removeListener("request:start", listener);

    expect(requests.length).toBeGreaterThan(0);
    for (const request of requests) {
      expect(request.body.model).toEqual("claude-haiku-5-5");
      expect(request.body).not.toHaveProperty("fallbacks");
      expect(request.beta ?? "").not.toContain("server-side-fallback");
    }
  });

  test("given: Sonnet chosen in ASSISTANT_MODEL, should: use it with the server-side fallback", async () => {
    vi.stubEnv("ASSISTANT_MODEL", "claude-sonnet-5-5");
    const setupData = await setup();
    const bodies: Record<string, unknown>[] = [];
    const listener = async ({ request }: { request: Request }) => {
      if (request.url.startsWith("https://api.anthropic.com/")) {
        bodies.push((await request.clone().json()) as Record<string, unknown>);
      }
    };
    server.events.on("request:start", listener);

    await chat(setupData, { message: "Which templates do I have?" });
    server.events.removeListener("request:start", listener);
    vi.stubEnv("ASSISTANT_MODEL", undefined as unknown as string);

    expect(bodies[0]).toMatchObject({
      fallbacks: "default",
      model: "claude-sonnet-5-5",
    });
  });

  test("given: the Claude API fails or declines, should: end the turn with an error event", async () => {
    const setupData = await setup();
    server.use(
      http.post("https://api.anthropic.com/v1/messages", () =>
        // A 400 isn't retried, so the failure shows straight away.
        HttpResponse.json(
          {
            error: { message: "Bad request", type: "invalid_request_error" },
            type: "error",
          },
          { status: 400 },
        ),
      ),
    );

    const { events } = await chat(setupData, { message: "Hello" });

    expect(eventsOf(events, "error")).toEqual([
      { code: "unavailable", type: "error" },
    ]);
    expect(events.at(-1)).toEqual({ type: "done" });
  });

  test("given: a turn cut off between a tool call and its result, should: still replay as a valid history", async () => {
    const setupData = await setup();
    const conversation = await prisma.assistantConversation.create({
      data: {
        organizationId: setupData.organization.id,
        title: "Cut off",
        userId: setupData.user.id,
      },
    });
    await prisma.assistantMessage.create({
      data: {
        content: [{ text: "Hi", type: "text" }],
        conversationId: conversation.id,
        role: "user",
        text: "Hi",
      },
    });
    await prisma.assistantMessage.create({
      data: {
        content: [
          {
            id: "toolu_1",
            input: {},
            name: "list_workflows",
            type: "tool_use",
          },
        ],
        conversationId: conversation.id,
        role: "assistant",
      },
    });

    const history = await loadHistory(conversation.id);

    expect(history.at(-1)).toEqual({
      content: [
        {
          content: "Interrupted before this tool ran.",
          is_error: true,
          tool_use_id: "toolu_1",
          type: "tool_result",
        },
      ],
      role: "user",
    });
  });

  test("given: a template picked on the card, should: switch the draft and tell the model next time", async () => {
    const setupData = await setup();
    const [design] = getTemplatesByType("invoice");
    if (!design) throw new Error("No built-in invoice design");
    const template = await prisma.template.create({
      data: {
        colorPalette: design.colorPalette,
        globalStyles: design.globalStyles,
        name: "Red invoice",
        organizationId: setupData.organization.id,
        sections: design.sections as never,
        type: "invoice",
      },
    });
    const { events } = await chat(setupData, { message: "Invoice Adaeze" });
    const conversationId = eventsOf(events, "conversation")[0]?.id ?? "";
    const card = eventsOf(events, "draft")[0]?.card as DraftCard;
    const url = `http://localhost:3000/organizations/${setupData.organization.slug}/assistant/actions/${card.draftId}/template`;

    const result = (await templateAction(
      await membershipArgs({
        ...setupData,
        params: { actionId: card.draftId },
        path: `/actions/${card.draftId}/template`,
        pattern: `${base}/actions/:actionId/template`,
        request: await createAuthenticatedRequest({
          formData: toFormData({ templateId: template.id }),
          url,
          user: setupData.user,
        }),
      }),
    )) as unknown as { data: { ok: boolean; card: DraftCard } };

    expect(result.data).toMatchObject({
      card: { summary: { template: { id: template.id, name: "Red invoice" } } },
      ok: true,
    });
    expect(result.data.card.payloadHash).not.toEqual(card.payloadHash);
    expect(
      await prisma.assistantConversation.findUniqueOrThrow({
        where: { id: conversationId },
      }),
    ).toMatchObject({
      pendingNotes: [expect.stringContaining('to the template "Red invoice"')],
    });
  });
});
