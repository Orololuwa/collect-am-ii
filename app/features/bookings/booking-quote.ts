import { z } from "zod";

import type { BookingAnswer } from "./booking-fields";
import { readClock } from "~/features/deals/event-time";

z.config({ jitless: true });

export const MAX_QUOTE_RULES = 30;
export const MAX_RULE_TEXT_LENGTH = 200;
/** No booking needs more of one thing than this from a single answer. */
export const MAX_COUNT_FROM_ANSWER = 1000;

/**
 * How a connected form's answers become lines on the first document:
 * - `answer`: when the question's answer includes `text`, add the product;
 * - `count`: add the product as many times as the number in the answer;
 * - `after`: add the product when the event starts at or after `time`.
 * Plus, optionally, a refundable caution of a fixed amount.
 */
export type QuoteRule =
  | { kind: "answer"; itemId: string; text: string; productId: string }
  | { kind: "count"; itemId: string; productId: string }
  | { kind: "after"; time: string; productId: string };

export type QuoteMap = {
  rules: QuoteRule[];
  /** The caution in minor units; null for none. */
  cautionMinor: number | null;
};

export const EMPTY_QUOTE_MAP: QuoteMap = { cautionMinor: null, rules: [] };

const productId = z.string().trim().min(1).max(64);
const itemId = z.string().trim().min(1).max(64);

export const quoteRuleSchema = z.discriminatedUnion("kind", [
  z.object({
    itemId,
    kind: z.literal("answer"),
    productId,
    text: z.string().trim().min(1).max(MAX_RULE_TEXT_LENGTH),
  }),
  z.object({ itemId, kind: z.literal("count"), productId }),
  z.object({
    kind: z.literal("after"),
    productId,
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  }),
]);

export const quoteMapSchema = z.object({
  cautionMinor: z.number().int().positive().nullable().default(null),
  rules: z.array(quoteRuleSchema).max(MAX_QUOTE_RULES).default([]),
});

/** Reads a stored quote map, dropping any rule that isn't one. */
export function parseQuoteMap(value: unknown): QuoteMap {
  if (!value || typeof value !== "object") return EMPTY_QUOTE_MAP;
  const stored = value as { rules?: unknown; cautionMinor?: unknown };
  const rules = Array.isArray(stored.rules)
    ? stored.rules.flatMap((rule) => {
        const parsed = quoteRuleSchema.safeParse(rule);
        return parsed.success ? [parsed.data] : [];
      })
    : [];
  const caution = z.number().int().positive().safeParse(stored.cautionMinor);
  return {
    cautionMinor: caution.success ? caution.data : null,
    rules: rules.slice(0, MAX_QUOTE_RULES),
  };
}

/** Lowercase, single spaces, and "₦350,000" and "₦350000" read the same. */
function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** The first whole number in an answer: "2 extra mascots" → 2, "None" → 0. */
export function countInAnswer(answer: string) {
  const match = /\d+/.exec(answer.replace(/(\d),(?=\d{3}\b)/g, "$1"));
  return match ? Math.min(Number(match[0]), MAX_COUNT_FROM_ANSWER) : 0;
}

export type QuoteLine = {
  productId: string;
  quantity: number;
  /** Which rule added it, for explaining the draft. */
  reason: string;
};

export type BookingQuote = {
  lines: QuoteLine[];
  cautionMinor: number | null;
  /** Answers to mapped questions that no rule matched. */
  unmatched: { question: string; answer: string }[];
};

/**
 * The lines a booking's answers add up to. Lines for the same product are
 * merged, so "1 extra mascot" twice is 2.
 */
export function quoteBooking({
  answers,
  eventTime,
  map,
}: {
  answers: BookingAnswer[];
  eventTime: string;
  map: QuoteMap;
}): BookingQuote {
  const byItem = new Map(answers.map((answer) => [answer.itemId, answer]));
  const lines = new Map<string, QuoteLine>();
  const add = (productId: string, quantity: number, reason: string) => {
    if (quantity <= 0) return;
    const existing = lines.get(productId);
    lines.set(
      productId,
      existing
        ? {
            ...existing,
            quantity: existing.quantity + quantity,
            reason: `${existing.reason}; ${reason}`,
          }
        : { productId, quantity, reason },
    );
  };

  const matchedItems = new Set<string>();
  const answerRuleItems = new Set<string>();
  for (const rule of map.rules) {
    switch (rule.kind) {
      case "answer": {
        answerRuleItems.add(rule.itemId);
        const answer = byItem.get(rule.itemId);
        if (answer && normalize(answer.answer).includes(normalize(rule.text))) {
          matchedItems.add(rule.itemId);
          add(
            rule.productId,
            1,
            `"${answer.question}" includes "${rule.text}"`,
          );
        }
        break;
      }
      case "count": {
        const answer = byItem.get(rule.itemId);
        const count = answer ? countInAnswer(answer.answer) : 0;
        add(rule.productId, count, `${count} from "${answer?.question ?? ""}"`);
        break;
      }
      case "after": {
        const clock = readClock(eventTime);
        const [hours, minutes] = rule.time.split(":").map(Number);
        if (
          clock &&
          clock[0] * 60 + clock[1] >= (hours ?? 0) * 60 + (minutes ?? 0)
        ) {
          add(rule.productId, 1, `starts at ${eventTime}, from ${rule.time}`);
        }
        break;
      }
    }
  }

  const unmatched = [...answerRuleItems].flatMap((id) => {
    const answer = byItem.get(id);
    return answer?.answer && !matchedItems.has(id)
      ? [{ answer: answer.answer, question: answer.question }]
      : [];
  });

  return {
    cautionMinor: map.cautionMinor,
    lines: [...lines.values()],
    unmatched,
  };
}
