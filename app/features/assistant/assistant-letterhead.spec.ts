import { describe, expect, test, vi } from "vitest";

import { confirmAssistantAction } from "./assistant-actions.server";
import { buildSetupCard } from "./assistant-setup.server";
import type { AssistantToolContext } from "./assistant-tool";
import { runAssistantTool } from "./assistant-tools.server";
import type { LetterheadChange } from "./assistant-types";
import { DEFAULT_LETTERHEAD } from "~/features/documents/letterhead";
import { retrieveLetterhead } from "~/features/documents/letterhead.server";
import { setupUserWithOrgAndAddAsMember } from "~/test/server-test-utils";
import { prisma } from "~/utils/database.server";

const { logoColors } = vi.hoisted(() => ({
  logoColors: vi.fn<(url: string) => Promise<string[]>>(),
}));
vi.mock("~/features/documents/logo-colors.server", () => ({ logoColors }));

async function setup() {
  const { organization, user } = await setupUserWithOrgAndAddAsMember();
  const context: AssistantToolContext = {
    organizationId: organization.id,
    userId: user.id,
  };
  return { context, organization, user };
}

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

async function confirm(context: AssistantToolContext, actionId: string) {
  const action = await prisma.assistantPendingAction.findUniqueOrThrow({
    where: { id: actionId },
  });
  return await confirmAssistantAction({
    ...context,
    actionId,
    email: { appName: "CollectAm", replyTo: "owner@example.com" },
    payloadHash: action.payloadHash,
  });
}

type Draft = {
  actionId: string;
  changes: LetterheadChange[];
  warnings: string[];
};

describe("the letterhead from the assistant", () => {
  test("given: no letterhead yet, should: show the defaults and that it isn't saved", async () => {
    const { context, organization } = await setup();

    const letterhead = await tool<{
      saved: boolean;
      printedName: string;
      settings: Record<string, unknown>;
    }>("get_letterhead", {}, context);

    expect(letterhead.saved).toEqual(false);
    expect(letterhead.printedName).toEqual(organization.name);
    expect(letterhead.settings.mainColor).toEqual(DEFAULT_LETTERHEAD.mainColor);
  });

  test("given: a change, should: prepare only what differs, and save it once the member confirms", async () => {
    const { context } = await setup();

    const draft = await tool<Draft>(
      "update_letterhead",
      {
        headerStyle: "band",
        mainColor: "#C2185B",
        phone: "0812 874 3495",
        textColor: DEFAULT_LETTERHEAD.textColor,
      },
      context,
    );

    expect(draft.changes).toEqual([
      { field: "mainColor", from: DEFAULT_LETTERHEAD.mainColor, to: "#c2185b" },
      { field: "headerStyle", from: "classic", to: "band" },
      { field: "phone", from: "", to: "0812 874 3495" },
    ]);
    // Nothing is saved before the member confirms.
    expect(await retrieveLetterhead(context.organizationId)).toBeNull();

    const card = await buildSetupCard({ ...context, actionId: draft.actionId });
    expect(card?.kind).toEqual("updateLetterhead");
    expect(card?.status).toEqual("pending");
    expect(card?.letterhead?.preview.headerStyle).toEqual("band");
    expect(card?.letterhead?.preview.letterhead.mainColor).toEqual("#c2185b");

    const outcome = await confirm(context, draft.actionId);
    expect(outcome.status).toEqual("confirmed");
    const saved = await retrieveLetterhead(context.organizationId);
    expect(saved).toMatchObject({
      headerStyle: "band",
      mainColor: "#c2185b",
      phone: "0812 874 3495",
    });
    const done = await buildSetupCard({ ...context, actionId: draft.actionId });
    expect(done?.status).toEqual("done");
  });

  test("given: the letterhead changed on its page after the card was made, should: keep that change and add the card's", async () => {
    const { context } = await setup();
    const draft = await tool<Draft>(
      "update_letterhead",
      { headingFont: "Poppins" },
      context,
    );
    await prisma.letterhead.create({
      data: {
        ...DEFAULT_LETTERHEAD,
        organizationId: context.organizationId,
        tagline: "Surprises · Smiles",
      },
    });

    await confirm(context, draft.actionId);

    expect(await retrieveLetterhead(context.organizationId)).toMatchObject({
      headingFont: "Poppins",
      tagline: "Surprises · Smiles",
    });
  });

  test("given: settings it already has, or a pale main colour, should: say so", async () => {
    const { context } = await setup();

    const same = await runAssistantTool(
      "update_letterhead",
      { headerStyle: "classic" },
      context,
    );
    const pale = await tool<Draft>(
      "update_letterhead",
      { mainColor: "#f8bbd0" },
      context,
    );
    const notAColour = await runAssistantTool(
      "update_letterhead",
      { mainColor: "pink" },
      context,
    );

    const quoted = await tool<Draft>(
      "update_letterhead",
      { accentColor: '""', footerText: "Thank you" },
      context,
    );
    expect(quoted.changes).toEqual([
      { field: "footerText", from: "", to: "Thank you" },
    ]);

    expect(same.ok).toEqual(false);
    expect(!same.ok && same.error.code).toEqual("noChange");
    expect(pale.warnings[0]).toMatch(/main colour is light/);
    expect(notAColour.ok).toEqual(false);
  });

  test("given: a logo, should: suggest its colours as the main and accent colours", async () => {
    const { context, organization } = await setup();
    await prisma.organization.update({
      data: { imageUrl: "https://res.cloudinary.com/demo/logo.png" },
      where: { id: organization.id },
    });
    logoColors.mockResolvedValueOnce(["#6b7f2c", "#d4ef5f"]);

    const colors = await tool<{
      colors: string[];
      suggestion: { mainColor: string; accentColor: string };
    }>("read_logo_colors", {}, context);

    expect(logoColors).toHaveBeenCalledWith(
      "https://res.cloudinary.com/demo/logo.png",
    );
    expect(colors.suggestion).toEqual({
      accentColor: "#d4ef5f",
      mainColor: "#6b7f2c",
    });
  });

  test("given: no logo, should: say the member can upload one", async () => {
    const { context, organization } = await setup();
    await prisma.organization.update({
      data: { imageUrl: "" },
      where: { id: organization.id },
    });

    const result = await runAssistantTool("read_logo_colors", {}, context);

    expect(!result.ok && result.error.code).toEqual("noLogo");
  });
});
