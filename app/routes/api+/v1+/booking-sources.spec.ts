import { createId } from "@paralleldrive/cuid2";
import { describe, expect, test } from "vitest";

import { action } from "./booking-sources.$sourceId.responses";
import { createOrRegenerateApiKey } from "~/features/organizations/settings/api-keys/api-key-model.server";
import {
  encryptApiKey,
  generateApiKey,
  getApiKeyPrefix,
} from "~/features/organizations/settings/api-keys/api-key-utils.server";
import { resendHandlers } from "~/test/mocks/handlers/resend";
import { readEmail } from "~/test/mocks/utils";
import { setupMockServerLifecycle } from "~/test/msw-test-utils";
import { setupUserWithOrgAndAddAsMember } from "~/test/server-test-utils";
import { createTestContextProvider } from "~/test/test-utils";
import { prisma } from "~/utils/database.server";

const pattern = "/api/v1/booking-sources/:sourceId/responses";

setupMockServerLifecycle(...resendHandlers);

async function post({
  sourceId,
  body,
  headers,
}: {
  sourceId: string;
  body: unknown;
  headers: Record<string, string>;
}) {
  const request = new Request(
    `http://localhost:3000/api/v1/booking-sources/${sourceId}/responses`,
    {
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "Content-Type": "application/json", ...headers },
      method: "POST",
    },
  );
  const params = { sourceId };
  try {
    const response = await action({
      context: await createTestContextProvider({ params, pattern, request }),
      params,
      request,
      unstable_pattern: pattern,
    });
    return response as unknown as {
      data: Record<string, unknown>;
      init: { status?: number } | null;
    };
  } catch (error) {
    if (error instanceof Response) {
      return { data: await error.json(), init: { status: error.status } };
    }
    throw error;
  }
}

const statusOf = (result: { init: { status?: number } | null }) =>
  result.init?.status ?? 200;

/** Answers in the shape the Apps Script sends, from the booking form. */
function bookingAnswers({
  name = "Tolu Adeyemi",
  phone = "0812 874 3495",
  email = "",
} = {}) {
  return [
    {
      answer: "Unforgettable Moment — ₦350,000 (30 minutes)",
      itemId: 101,
      question: "Which package would you like to book?",
    },
    { answer: name, itemId: 102, question: "Customer full name" },
    { answer: phone, itemId: 103, question: "Phone / WhatsApp" },
    { answer: email, itemId: 104, question: "Email (optional)" },
    { answer: "2026-12-19", itemId: 105, question: "Event date" },
    { answer: "19:30", itemId: 106, question: "Preferred time" },
    {
      answer: "12 Admiralty Way, Lekki",
      itemId: 107,
      question: "Venue / full address",
    },
    { answer: ["Red", "Gold"], itemId: 108, question: "Balloon colours" },
  ];
}

async function setup({ notifyEmails = [] as string[], paused = false } = {}) {
  const { organization, user } = await setupUserWithOrgAndAddAsMember();
  const apiKey = await createOrRegenerateApiKey(organization.id, user.id);
  const source = await prisma.bookingSource.create({
    data: {
      name: "Booking form",
      notifyEmails,
      organizationId: organization.id,
      pausedAt: paused ? new Date() : null,
    },
  });
  return { apiKey, organization, source, user };
}

describe("/api/v1/booking-sources/:sourceId/responses route action", () => {
  test("given: no API key, should: return 401", async () => {
    const { source } = await setup();

    const result = await post({
      body: {
        answers: [],
        responseId: "r1",
        submittedAt: new Date().toISOString(),
      },
      headers: {},
      sourceId: source.id,
    });

    expect(statusOf(result)).toEqual(401);
  });

  test("given: a response, should: save the booking, add the customer, guess the field map and tell the members", async () => {
    const notifyEmail = `bookings-${createId()}@example.com`;
    const { apiKey, organization, source, user } = await setup({
      notifyEmails: [notifyEmail],
    });

    const result = await post({
      body: {
        answers: bookingAnswers(),
        respondentEmail: "Tolu.Adeyemi@Example.com",
        responseId: "response-1",
        submittedAt: "2026-12-09T10:15:00.000Z",
      },
      headers: { "collect-am-api-key": apiKey },
      sourceId: source.id,
    });

    expect(statusOf(result)).toEqual(201);
    const booking = await prisma.bookingRequest.findFirstOrThrow({
      include: { customer: true },
      where: { sourceId: source.id },
    });
    expect(booking).toMatchObject({
      customerName: "Tolu Adeyemi",
      email: "tolu.adeyemi@example.com",
      eventDate: "2026-12-19",
      eventTime: "19:30",
      externalId: "response-1",
      packageAnswer: "Unforgettable Moment — ₦350,000 (30 minutes)",
      phone: "0812 874 3495",
      status: "new",
      venue: "12 Admiralty Way, Lekki",
    });
    expect(booking.answers).toContainEqual({
      answer: "Red, Gold",
      itemId: "108",
      question: "Balloon colours",
    });
    expect(booking.customer).toMatchObject({
      email: "tolu.adeyemi@example.com",
      name: "Tolu Adeyemi",
      organizationId: organization.id,
      phoneNormalized: "+2348128743495",
    });

    const updated = await prisma.bookingSource.findUniqueOrThrow({
      where: { id: source.id },
    });
    expect(updated.fieldMap).toEqual({
      customerName: "102",
      email: "104",
      eventDate: "105",
      eventTime: "106",
      package: "101",
      phone: "103",
      venue: "107",
    });
    expect(updated.lastReceivedAt).not.toBeNull();

    const notification = await prisma.notificationRecipient.findFirst({
      include: { notification: true },
      where: { userId: user.id },
    });
    expect(notification?.notification.content).toMatchObject({
      href: `/organizations/${organization.slug}/bookings/${booking.id}`,
      text: expect.stringContaining("New booking from Tolu Adeyemi"),
    });
    for (const address of [user.email.toLowerCase(), notifyEmail]) {
      const email = await readEmail(address);
      expect(email?.subject).toContain("New booking from Tolu Adeyemi");
      expect(email?.html).toContain("0812 874 3495");
      expect(email?.html).toContain("12 Admiralty Way, Lekki");
    }
  });

  test("given: the same response twice, should: keep one booking and say it was a duplicate", async () => {
    const { apiKey, source } = await setup();
    const body = {
      answers: bookingAnswers(),
      responseId: "response-twice",
      submittedAt: "2026-12-09T10:15:00.000Z",
    };

    const first = await post({
      body,
      headers: { "collect-am-api-key": apiKey },
      sourceId: source.id,
    });
    const second = await post({
      body,
      headers: { "collect-am-api-key": apiKey },
      sourceId: source.id,
    });

    expect(statusOf(first)).toEqual(201);
    expect(statusOf(second)).toEqual(200);
    expect(second.data).toMatchObject({ data: { duplicate: true } });
    expect(
      await prisma.bookingRequest.count({ where: { sourceId: source.id } }),
    ).toEqual(1);
  });

  test("given: a customer with the same phone typed differently, should: use them and add the email they lacked", async () => {
    const { apiKey, organization, source } = await setup();
    const existing = await prisma.customer.create({
      data: {
        email: null,
        name: "Tolu A.",
        organizationId: organization.id,
        phone: "+234 812 874 3495",
        phoneNormalized: "+2348128743495",
      },
    });

    const result = await post({
      body: {
        answers: bookingAnswers({
          email: "tolu@example.com",
          phone: "08128743495",
        }),
        responseId: "response-phone",
        submittedAt: "2026-12-09T10:15:00.000Z",
      },
      headers: { Authorization: `Bearer ${apiKey}` },
      sourceId: source.id,
    });

    expect(statusOf(result)).toEqual(201);
    const booking = await prisma.bookingRequest.findFirstOrThrow({
      where: { sourceId: source.id },
    });
    expect(booking.customerId).toEqual(existing.id);
    const customer = await prisma.customer.findUniqueOrThrow({
      where: { id: existing.id },
    });
    expect(customer.email).toEqual("tolu@example.com");
    expect(
      await prisma.customer.count({
        where: { organizationId: organization.id },
      }),
    ).toEqual(1);
  });

  test("given: another organization's form, should: return 404", async () => {
    const { apiKey } = await setup();
    const { source: otherSource } = await setup();

    const result = await post({
      body: {
        answers: bookingAnswers(),
        responseId: "r",
        submittedAt: "2026-12-09T10:15:00.000Z",
      },
      headers: { "collect-am-api-key": apiKey },
      sourceId: otherSource.id,
    });

    expect(statusOf(result)).toEqual(404);
    expect(
      await prisma.bookingRequest.count({
        where: { sourceId: otherSource.id },
      }),
    ).toEqual(0);
  });

  test("given: a paused form, should: return 409 and save nothing", async () => {
    const { apiKey, source } = await setup({ paused: true });

    const result = await post({
      body: {
        answers: bookingAnswers(),
        responseId: "r",
        submittedAt: "2026-12-09T10:15:00.000Z",
      },
      headers: { "collect-am-api-key": apiKey },
      sourceId: source.id,
    });

    expect(statusOf(result)).toEqual(409);
    expect(
      await prisma.bookingRequest.count({ where: { sourceId: source.id } }),
    ).toEqual(0);
  });

  test("given: a body that isn't a response, should: return 400", async () => {
    const { apiKey, source } = await setup();

    const notJson = await post({
      body: "{",
      headers: { "collect-am-api-key": apiKey },
      sourceId: source.id,
    });
    const missing = await post({
      body: { answers: [] },
      headers: { "collect-am-api-key": apiKey },
      sourceId: source.id,
    });

    expect(statusOf(notJson)).toEqual(400);
    expect(statusOf(missing)).toEqual(400);
    expect(missing.data).toMatchObject({ error: { code: "invalid_response" } });
  });

  test("given: a key made before key hashes existed, should: accept it and store its hash", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();
    const apiKey = generateApiKey();
    await prisma.organizationApiKey.create({
      data: {
        createdById: user.id,
        encryptedKey: encryptApiKey(apiKey),
        keyPrefix: getApiKeyPrefix(apiKey),
        organizationId: organization.id,
      },
    });
    const source = await prisma.bookingSource.create({
      data: { name: "Booking form", organizationId: organization.id },
    });

    const result = await post({
      body: {
        answers: bookingAnswers(),
        responseId: "legacy",
        submittedAt: "2026-12-09T10:15:00.000Z",
      },
      headers: { "collect-am-api-key": apiKey },
      sourceId: source.id,
    });

    expect(statusOf(result)).toEqual(201);
    const key = await prisma.organizationApiKey.findUniqueOrThrow({
      where: { organizationId: organization.id },
    });
    expect(key.keyHash).not.toBeNull();
  });
});
