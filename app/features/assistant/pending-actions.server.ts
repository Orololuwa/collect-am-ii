import { createHash } from "node:crypto";

import type {
  AssistantActionKind,
  AssistantPendingAction,
  Prisma,
} from "~/generated/client";
import { prisma } from "~/utils/database.server";

/** How long a draft can wait for its Send before it has to be redone. */
export const PENDING_ACTION_TTL_MS = 30 * 60 * 1000;

/** JSON with object keys sorted, so equal payloads always hash the same. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries
      .map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function hashPayload(payload: unknown) {
  return createHash("sha256").update(canonicalJson(payload)).digest("hex");
}

type Owner = { organizationId: string; userId: string };

function expiryFromNow() {
  return new Date(Date.now() + PENDING_ACTION_TTL_MS);
}

export async function createPendingAction({
  organizationId,
  userId,
  kind,
  payload,
  conversationId,
}: Owner & {
  kind: AssistantActionKind;
  payload: Prisma.InputJsonValue;
  conversationId?: string | null;
}) {
  return await prisma.assistantPendingAction.create({
    data: {
      conversationId: conversationId ?? null,
      expiresAt: expiryFromNow(),
      kind,
      organizationId,
      payload,
      payloadHash: hashPayload(payload),
      userId,
    },
  });
}

/** A pending action, only for the member who it belongs to. */
export async function retrievePendingAction({
  id,
  organizationId,
  userId,
}: Owner & { id: string }) {
  return await prisma.assistantPendingAction.findFirst({
    where: { id, organizationId, userId },
  });
}

/**
 * Swaps in a revised payload and restarts the clock. Only works while the
 * action is still pending; returns null otherwise.
 */
export async function replacePendingActionPayload({
  id,
  organizationId,
  userId,
  payload,
}: Owner & { id: string; payload: Prisma.InputJsonValue }) {
  const { count } = await prisma.assistantPendingAction.updateMany({
    data: {
      expiresAt: expiryFromNow(),
      payload,
      payloadHash: hashPayload(payload),
    },
    where: {
      expiresAt: { gt: new Date() },
      id,
      organizationId,
      status: "pending",
      userId,
    },
  });
  return count === 0
    ? null
    : await retrievePendingAction({ id, organizationId, userId });
}

export async function cancelPendingAction({
  id,
  organizationId,
  userId,
}: Owner & { id: string }) {
  const { count } = await prisma.assistantPendingAction.updateMany({
    data: { status: "cancelled" },
    where: { id, organizationId, status: "pending", userId },
  });
  return count > 0;
}

/** Why a confirm didn't run. */
export type ConfirmRefusal =
  /** No such action for this member. */
  | "notFound"
  /** Its time ran out; the assistant has to draft it again. */
  | "expired"
  /** The draft was revised after this Send button was shown. */
  | "changed"
  | "cancelled"
  /** Another confirm for it is still running. */
  | "inProgress";

export type ConfirmOutcome =
  | {
      status: "confirmed";
      result: Prisma.JsonValue;
      /** It had already been confirmed: nothing ran twice. */
      alreadyConfirmed: boolean;
    }
  | { status: "refused"; reason: ConfirmRefusal };

async function explainRefusal(
  owner: Owner & { id: string; payloadHash: string },
): Promise<ConfirmOutcome> {
  const action = await retrievePendingAction(owner);
  if (!action) {
    return { reason: "notFound", status: "refused" };
  }
  if (action.status === "confirmed") {
    // A double click, or a retry after a dropped response.
    return action.payloadHash === owner.payloadHash
      ? { alreadyConfirmed: true, result: action.result, status: "confirmed" }
      : { reason: "changed", status: "refused" };
  }
  if (action.status === "cancelled") {
    return { reason: "cancelled", status: "refused" };
  }
  if (action.status === "running") {
    return { reason: "inProgress", status: "refused" };
  }
  if (action.payloadHash !== owner.payloadHash) {
    return { reason: "changed", status: "refused" };
  }
  return { reason: "expired", status: "refused" };
}

/**
 * Runs a pending action once, for the member it belongs to, only if the
 * payload they saw (its hash) is still the one stored.
 *
 * The action is claimed before `execute` runs, so a double click can't run it
 * twice. If `execute` throws, the claim is released and the action stays
 * pending; `execute` must therefore be all-or-nothing (one transaction).
 * Follow-up work that shouldn't undo the action, like sending emails, goes in
 * `afterConfirm`.
 */
export async function confirmPendingAction({
  id,
  organizationId,
  userId,
  payloadHash,
  execute,
}: Owner & {
  id: string;
  payloadHash: string;
  execute: (action: AssistantPendingAction) => Promise<{
    result: Prisma.InputJsonValue;
    afterConfirm?: () => Promise<void>;
  }>;
}): Promise<ConfirmOutcome> {
  const { count } = await prisma.assistantPendingAction.updateMany({
    data: { status: "running" },
    where: {
      expiresAt: { gt: new Date() },
      id,
      organizationId,
      payloadHash,
      status: "pending",
      userId,
    },
  });
  if (count === 0) {
    return await explainRefusal({ id, organizationId, payloadHash, userId });
  }

  const action = await prisma.assistantPendingAction.findUniqueOrThrow({
    where: { id },
  });
  let outcome: Awaited<ReturnType<typeof execute>>;
  try {
    outcome = await execute(action);
  } catch (error) {
    await prisma.assistantPendingAction.update({
      data: { status: "pending" },
      where: { id },
    });
    throw error;
  }

  const confirmed = await prisma.assistantPendingAction.update({
    data: {
      confirmedAt: new Date(),
      result: outcome.result,
      status: "confirmed",
    },
    where: { id },
  });
  if (outcome.afterConfirm) {
    try {
      await outcome.afterConfirm();
    } catch (error) {
      console.error("Assistant action follow-up failed:", error);
    }
  }
  return {
    alreadyConfirmed: false,
    result: confirmed.result,
    status: "confirmed",
  };
}
