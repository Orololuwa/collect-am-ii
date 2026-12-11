import { describe, expect, test } from "vitest";

import { loader as bookingsRedirect } from "../bookings.$";
import { loader as listLoader } from "./_index";
import { action as bookingAction, loader as bookingLoader } from "./$bookingId";
import { action as formsAction } from "./connected._index";
import {
  action as formAction,
  loader as formLoader,
} from "./connected.$sourceId";
import {
  ARCHIVE_BOOKING_FORM_INTENT,
  CREATE_BOOKING_FORM_INTENT,
  SAVE_BOOKING_FORM_INTENT,
  SET_BOOKING_STATUS_INTENT,
} from "~/features/bookings/bookings-constants";
import type { UserAccount } from "~/generated/client";
import { auth0Handlers } from "~/test/mocks/handlers/auth0";
import { setupMockServerLifecycle } from "~/test/msw-test-utils";
import { setupUserWithOrgAndAddAsMember } from "~/test/server-test-utils";
import {
  createAuthenticatedRequest,
  createOrganizationMembershipTestContextProvider,
} from "~/test/test-utils";
import { prisma } from "~/utils/database.server";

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

function form(entries: [string, string][]) {
  const formData = new FormData();
  for (const [key, value] of entries) formData.append(key, value);
  return formData;
}

async function setupFormWithBooking() {
  const { organization, user } = await setupUserWithOrgAndAddAsMember();
  const source = await prisma.bookingSource.create({
    data: {
      fieldMap: { customerName: "1" },
      name: "Booking form",
      organizationId: organization.id,
      questions: [
        { itemId: "1", question: "Customer full name" },
        { itemId: "2", question: "Phone / WhatsApp" },
      ],
    },
  });
  const booking = await prisma.bookingRequest.create({
    data: {
      answers: [
        { answer: "Tolu Adeyemi", itemId: "1", question: "Customer full name" },
        { answer: "08128743495", itemId: "2", question: "Phone / WhatsApp" },
      ],
      customerName: "Tolu Adeyemi",
      externalId: "response-1",
      organizationId: organization.id,
      phone: "08128743495",
      sourceId: source.id,
      submittedAt: new Date("2026-12-09T10:15:00.000Z"),
    },
  });
  return { booking, organization, source, user };
}

describe("bookings routes", () => {
  test("given: a new booking, should: list it under New with its count", async () => {
    const { organization, user, booking } = await setupFormWithBooking();

    const result = (await callRoute({
      handler: listLoader,
      params: { organizationSlug: organization.slug },
      path: `/organizations/${organization.slug}/forms`,
      pattern: "/organizations/:organizationSlug/forms",
      user,
    })) as { data: { bookings: { id: string }[]; newCount: number } };

    expect(result.data.newCount).toEqual(1);
    expect(result.data.bookings.map(({ id }) => id)).toEqual([booking.id]);
  });

  test("given: a booking marked as spam, should: drop it from New", async () => {
    const { organization, user, booking } = await setupFormWithBooking();
    const params = {
      bookingId: booking.id,
      organizationSlug: organization.slug,
    };
    const path = `/organizations/${organization.slug}/forms/${booking.id}`;
    const pattern = "/organizations/:organizationSlug/forms/:bookingId";

    await callRoute({
      formData: form([
        ["intent", SET_BOOKING_STATUS_INTENT],
        ["status", "spam"],
      ]),
      handler: bookingAction,
      params,
      path,
      pattern,
      user,
    });

    const saved = await prisma.bookingRequest.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(saved.status).toEqual("spam");
    const detail = (await callRoute({
      handler: bookingLoader,
      params,
      path,
      pattern,
      user,
    })) as { data: { booking: { answers: unknown[] } } };
    expect(detail.data.booking.answers).toHaveLength(2);
  });

  test("given: another organization's booking, should: return 404", async () => {
    const { booking } = await setupFormWithBooking();
    const { organization, user } = await setupUserWithOrgAndAddAsMember();

    await expect(
      callRoute({
        handler: bookingLoader,
        params: { bookingId: booking.id, organizationSlug: organization.slug },
        path: `/organizations/${organization.slug}/forms/${booking.id}`,
        pattern: "/organizations/:organizationSlug/forms/:bookingId",
        user,
      }),
    ).rejects.toMatchObject({ init: { status: 404 } });
  });

  test("given: a new form, should: connect it with the member who added it as recipient", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();

    const response = (await callRoute({
      formData: form([
        ["intent", CREATE_BOOKING_FORM_INTENT],
        ["name", "Corporate form"],
      ]),
      handler: formsAction,
      params: { organizationSlug: organization.slug },
      path: `/organizations/${organization.slug}/forms/connected`,
      pattern: "/organizations/:organizationSlug/forms/connected",
      user,
    })) as Response;

    expect(response.status).toEqual(302);
    const source = await prisma.bookingSource.findFirstOrThrow({
      include: { recipients: true },
      where: { organizationId: organization.id },
    });
    expect(source.name).toEqual("Corporate form");
    expect(source.recipients.map((r) => r.userId)).toEqual([user.id]);
    expect(response.headers.get("Location")).toEqual(
      `/organizations/${organization.slug}/forms/connected/${source.id}`,
    );
  });

  test("given: settings for a form, should: save recipients, extra emails, the field map and the pause", async () => {
    const { organization, user, source } = await setupFormWithBooking();
    const params = { organizationSlug: organization.slug, sourceId: source.id };
    const path = `/organizations/${organization.slug}/forms/connected/${source.id}`;
    const pattern =
      "/organizations/:organizationSlug/forms/connected/:sourceId";

    await callRoute({
      formData: form([
        ["intent", SAVE_BOOKING_FORM_INTENT],
        ["name", "Surprise booking form"],
        ["recipientIds", user.id],
        ["notifyEmails", "Bookings@Example.com\nops@example.com"],
        ["paused", "on"],
        ["fieldMap.customerName", "1"],
        ["fieldMap.phone", "2"],
        ["fieldMap.venue", "not-a-question"],
      ]),
      handler: formAction,
      params,
      path,
      pattern,
      user,
    });

    const saved = await prisma.bookingSource.findUniqueOrThrow({
      include: { recipients: true },
      where: { id: source.id },
    });
    expect(saved).toMatchObject({
      fieldMap: { customerName: "1", phone: "2" },
      name: "Surprise booking form",
      notifyEmails: ["bookings@example.com", "ops@example.com"],
    });
    expect(saved.pausedAt).not.toBeNull();
    expect(saved.recipients.map((r) => r.userId)).toEqual([user.id]);

    const page = (await callRoute({
      handler: formLoader,
      params,
      path,
      pattern,
      user,
    })) as { data: { script: string } };
    expect(page.data.script).toContain(
      `/api/v1/booking-sources/${source.id}/responses`,
    );
    expect(page.data.script).toContain("collect-am-api-key");
  });

  test("given: more than five extra emails, should: refuse to save", async () => {
    const { organization, user, source } = await setupFormWithBooking();

    const result = (await callRoute({
      formData: form([
        ["intent", SAVE_BOOKING_FORM_INTENT],
        ["name", "Booking form"],
        [
          "notifyEmails",
          ["a", "b", "c", "d", "e", "f"]
            .map((x) => `${x}@example.com`)
            .join("\n"),
        ],
      ]),
      handler: formAction,
      params: { organizationSlug: organization.slug, sourceId: source.id },
      path: `/organizations/${organization.slug}/forms/connected/${source.id}`,
      pattern: "/organizations/:organizationSlug/forms/connected/:sourceId",
      user,
    })) as { init: { status?: number } | null };

    expect(result.init?.status).toEqual(400);
    const saved = await prisma.bookingSource.findUniqueOrThrow({
      where: { id: source.id },
    });
    expect(saved.notifyEmails).toEqual([]);
  });

  test("given: pricing rules and a caution, should: save them and price the booking with them", async () => {
    const { organization, user, source, booking } =
      await setupFormWithBooking();
    const product = await prisma.product.create({
      data: {
        currency: "NGN",
        name: "Visit by Tolu's favourite mascot",
        organizationId: organization.id,
        unitPriceMinor: 35_000_000,
      },
    });
    const otherOrganizationProduct = await prisma.product.create({
      data: {
        currency: "NGN",
        name: "Someone else's package",
        organizationId: (await setupUserWithOrgAndAddAsMember()).organization
          .id,
        unitPriceMinor: 100,
      },
    });
    const params = { organizationSlug: organization.slug, sourceId: source.id };
    const path = `/organizations/${organization.slug}/forms/connected/${source.id}`;
    const pattern =
      "/organizations/:organizationSlug/forms/connected/:sourceId";
    const save = (quoteMap: unknown) =>
      callRoute({
        formData: form([
          ["intent", SAVE_BOOKING_FORM_INTENT],
          ["name", "Booking form"],
          ["quoteMap", JSON.stringify(quoteMap)],
        ]),
        handler: formAction,
        params,
        path,
        pattern,
        user,
      }) as Promise<{ init: { status?: number } | null }>;

    const refused = await save({
      caution: "",
      rules: [
        {
          itemId: "1",
          kind: "answer",
          productId: otherOrganizationProduct.id,
          text: "Tolu",
        },
      ],
    });
    expect(refused.init?.status).toEqual(400);

    await save({
      caution: "50,000",
      rules: [
        { itemId: "1", kind: "answer", productId: product.id, text: "tolu" },
      ],
    });
    const saved = await prisma.bookingSource.findUniqueOrThrow({
      where: { id: source.id },
    });
    expect(saved.quoteMap).toEqual({
      cautionMinor: 5_000_000,
      rules: [
        { itemId: "1", kind: "answer", productId: product.id, text: "tolu" },
      ],
    });

    const page = (await callRoute({
      handler: bookingLoader,
      params: { bookingId: booking.id, organizationSlug: organization.slug },
      path: `/organizations/${organization.slug}/forms/${booking.id}`,
      pattern: "/organizations/:organizationSlug/forms/:bookingId",
      user,
    })) as {
      data: {
        booking: {
          quote: {
            cautionMinor: number | null;
            lines: { name: string; quantity: number }[];
          } | null;
        };
      };
    };
    expect(page.data.booking.quote).toMatchObject({
      cautionMinor: 5_000_000,
      lines: [{ name: "Visit by Tolu's favourite mascot", quantity: 1 }],
    });
  });

  test("given: a form being disconnected, should: archive it and keep its bookings", async () => {
    const { organization, user, source } = await setupFormWithBooking();

    const response = (await callRoute({
      formData: form([["intent", ARCHIVE_BOOKING_FORM_INTENT]]),
      handler: formAction,
      params: { organizationSlug: organization.slug, sourceId: source.id },
      path: `/organizations/${organization.slug}/forms/connected/${source.id}`,
      pattern: "/organizations/:organizationSlug/forms/connected/:sourceId",
      user,
    })) as Response;

    expect(response.status).toEqual(302);
    const saved = await prisma.bookingSource.findUniqueOrThrow({
      where: { id: source.id },
    });
    expect(saved.archivedAt).not.toBeNull();
    expect(
      await prisma.bookingRequest.count({ where: { sourceId: source.id } }),
    ).toEqual(1);
  });
});

describe("old bookings links", () => {
  const redirectFrom = (rest: string) => {
    const response = bookingsRedirect({
      params: { "*": rest, organizationSlug: "acme" },
      request: new Request(
        `http://localhost:3000/organizations/acme/bookings/${rest}`,
      ),
    } as never) as Response;
    return response.headers.get("Location");
  };

  test("given: old booking and connected form links, should: send them to the same place under Forms", () => {
    expect(redirectFrom("")).toEqual("/organizations/acme/forms");
    expect(redirectFrom("abc123")).toEqual("/organizations/acme/forms/abc123");
    expect(redirectFrom("forms")).toEqual(
      "/organizations/acme/forms/connected",
    );
    expect(redirectFrom("forms/src1")).toEqual(
      "/organizations/acme/forms/connected/src1",
    );
  });
});
