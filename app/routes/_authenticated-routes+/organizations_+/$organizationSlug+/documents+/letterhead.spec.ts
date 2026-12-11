import { describe, expect, test } from "vitest";

import { loader as templatesRedirect } from "../templates.$";
import { loader as termsRedirect } from "../terms.$";
import { action, loader } from "./letterhead";
import { SAVE_LETTERHEAD_INTENT } from "~/features/documents/letterhead-schemas";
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

const pattern = "/organizations/:organizationSlug/documents/letterhead";

async function callRoute<T>({
  handler,
  slug,
  user,
  formData,
}: {
  handler: (args: never) => Promise<T> | T;
  slug: string;
  user: UserAccount;
  formData?: FormData;
}) {
  const params = { organizationSlug: slug };
  const request = await createAuthenticatedRequest({
    formData,
    method: formData ? "POST" : "GET",
    url: `http://localhost:3000/organizations/${slug}/documents/letterhead`,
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

function form(entries: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    formData.append(key, value);
  }
  return formData;
}

const valid = {
  accentColor: "#f8bbd0",
  address: "Lekki Phase 1, Lagos",
  bodyFont: "Nunito",
  displayName: "",
  email: "",
  footerContact: "on",
  footerText: "Thank you for choosing us",
  headerStyle: "band",
  headingFont: "Poppins",
  instagram: "@mascotmoments_ng",
  intent: SAVE_LETTERHEAD_INTENT,
  logoSize: "large",
  mainColor: "#C2185B",
  phone: "0812 874 3495",
  registrationNumber: "RC 1234567",
  tagline: "Surprises · Smiles · Unforgettable Moments",
  textColor: "#111827",
  website: "mascotmoments.ng",
};

describe("documents/letterhead route", () => {
  test("given: an organization without a letterhead, should: show the defaults as not saved", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();

    const page = (await callRoute({
      handler: loader,
      slug: organization.slug,
      user,
    })) as { data: { saved: boolean; settings: { headerStyle: string } } };

    expect(page.data.saved).toEqual(false);
    expect(page.data.settings.headerStyle).toEqual("classic");
  });

  test("given: a letterhead, should: save it with tidy colours and show it as saved", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();

    await callRoute({
      formData: form(valid),
      handler: action,
      slug: organization.slug,
      user,
    });

    const saved = await prisma.letterhead.findUniqueOrThrow({
      where: { organizationId: organization.id },
    });
    expect(saved).toMatchObject({
      bodyFont: "Nunito",
      footerContact: true,
      headerStyle: "band",
      headingFont: "Poppins",
      logoSize: "large",
      logoUrl: "",
      mainColor: "#c2185b",
      pageNumbers: false,
      tagline: "Surprises · Smiles · Unforgettable Moments",
      updatedById: user.id,
    });
    const page = (await callRoute({
      handler: loader,
      slug: organization.slug,
      user,
    })) as { data: { saved: boolean } };
    expect(page.data.saved).toEqual(true);
  });

  test("given: a colour that isn't one and a font off the list, should: refuse to save", async () => {
    const { organization, user } = await setupUserWithOrgAndAddAsMember();

    const result = (await callRoute({
      formData: form({
        ...valid,
        headingFont: "Comic Sans",
        mainColor: "pink",
      }),
      handler: action,
      slug: organization.slug,
      user,
    })) as { init: { status?: number } | null };

    expect(result.init?.status).toEqual(400);
    expect(
      await prisma.letterhead.findUnique({
        where: { organizationId: organization.id },
      }),
    ).toBeNull();
  });
});

describe("old template and terms links", () => {
  const redirectFrom = (
    handler: (args: never) => unknown,
    path: string,
    rest: string,
  ) => {
    const response = handler({
      params: { "*": rest, organizationSlug: "acme" },
      request: new Request(`http://localhost:3000${path}?mode=edit`),
    } as never) as Response;
    return {
      location: response.headers.get("Location"),
      status: response.status,
    };
  };

  test("given: an old template link, should: send it to the same place under Documents", () => {
    expect(
      redirectFrom(
        templatesRedirect,
        "/organizations/acme/templates/abc123",
        "abc123",
      ),
    ).toEqual({
      location: "/organizations/acme/documents/abc123?mode=edit",
      status: 301,
    });
  });

  test("given: an old terms link, should: send it to Documents → Terms & Conditions", () => {
    expect(
      redirectFrom(termsRedirect, "/organizations/acme/terms", ""),
    ).toEqual({
      location: "/organizations/acme/documents/terms?mode=edit",
      status: 301,
    });
  });
});
