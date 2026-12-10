import { z } from "zod";

import type { BookingQuestion } from "./booking-fields";
import { parseAnswers } from "./booking-fields";
import type { QuoteMap } from "./booking-quote";
import {
  MAX_QUOTE_RULES,
  parseQuoteMap,
  quoteBooking,
  quoteRuleSchema,
} from "./booking-quote";
import { defaultCurrency } from "~/features/products/default-currency.server";
import {
  majorToMinorUnits,
  minorUnitsToMajorString,
} from "~/features/products/products-format";
import { prisma } from "~/utils/database.server";

z.config({ jitless: true });

/** Answers offered as suggestions per question, from recent bookings. */
const SUGGESTIONS_PER_QUESTION = 15;
const BOOKINGS_FOR_SUGGESTIONS = 100;

/** What the form page posts: the rules, and the caution as typed. */
const quoteMapInputSchema = z.object({
  caution: z.string().trim().max(20).default(""),
  rules: z.array(quoteRuleSchema).max(MAX_QUOTE_RULES).default([]),
});

export type QuoteMapIssue = "invalid" | "unknownProduct" | "unknownQuestion";

/**
 * Checks a quote map posted from the form page against the organization's
 * products and the form's questions. The caution is read in the currency of
 * the products the rules use, else the organization's usual one.
 */
export async function readQuoteMapInput({
  json,
  organizationId,
  questions,
}: {
  json: string;
  organizationId: string;
  questions: BookingQuestion[];
}): Promise<{ map: QuoteMap } | { issue: QuoteMapIssue }> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { issue: "invalid" };
  }
  const parsed = quoteMapInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { issue: "invalid" };
  }
  const { rules, caution } = parsed.data;

  const itemIds = new Set(questions.map((question) => question.itemId));
  if (
    rules.some((rule) => rule.kind !== "after" && !itemIds.has(rule.itemId))
  ) {
    return { issue: "unknownQuestion" };
  }
  const productIds = [...new Set(rules.map((rule) => rule.productId))];
  const products = await prisma.product.findMany({
    select: { currency: true, id: true },
    where: { archivedAt: null, id: { in: productIds }, organizationId },
  });
  if (products.length !== productIds.length) {
    return { issue: "unknownProduct" };
  }

  let cautionMinor: number | null = null;
  if (caution) {
    const amount = Number(caution.replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount < 0) {
      return { issue: "invalid" };
    }
    const currency =
      products[0]?.currency ?? (await defaultCurrency(organizationId));
    cautionMinor = majorToMinorUnits(String(amount), currency) || null;
  }
  return { map: { cautionMinor, rules } };
}

/** Everything the form page's pricing card needs. */
export async function retrieveQuoteMapEditor({
  organizationId,
  sourceId,
  quoteMap,
}: {
  organizationId: string;
  sourceId: string;
  quoteMap: unknown;
}) {
  const map = parseQuoteMap(quoteMap);
  const [products, recent] = await Promise.all([
    prisma.product.findMany({
      orderBy: { name: "asc" },
      select: {
        currency: true,
        id: true,
        name: true,
        unit: true,
        unitPriceMinor: true,
      },
      where: { archivedAt: null, organizationId },
    }),
    prisma.bookingRequest.findMany({
      orderBy: { submittedAt: "desc" },
      select: { answers: true },
      take: BOOKINGS_FOR_SUGGESTIONS,
      where: { organizationId, sourceId },
    }),
  ]);

  const suggestions: Record<string, string[]> = {};
  for (const booking of recent) {
    for (const { itemId, answer } of parseAnswers(booking.answers)) {
      const seen = suggestions[itemId] ?? [];
      suggestions[itemId] = seen;
      if (
        answer &&
        seen.length < SUGGESTIONS_PER_QUESTION &&
        !seen.includes(answer)
      ) {
        seen.push(answer);
      }
    }
  }

  const ruleProduct = map.rules
    .map((rule) => products.find((product) => product.id === rule.productId))
    .find(Boolean);
  const currency =
    ruleProduct?.currency ?? (await defaultCurrency(organizationId));
  return {
    caution:
      map.cautionMinor === null
        ? ""
        : minorUnitsToMajorString(map.cautionMinor, currency),
    currency,
    products,
    rules: map.rules,
    suggestions,
  };
}

/**
 * The lines a booking adds up to under its form's quote map, with each
 * product's name and price, in major units. Rules whose product was archived
 * since are left out.
 */
export async function quoteBookingRequest({
  bookingId,
  organizationId,
}: {
  bookingId: string;
  organizationId: string;
}) {
  const booking = await prisma.bookingRequest.findFirst({
    select: {
      answers: true,
      eventTime: true,
      source: { select: { quoteMap: true } },
    },
    where: { id: bookingId, organizationId },
  });
  if (!booking) return null;
  const map = parseQuoteMap(booking.source.quoteMap);
  const quote = quoteBooking({
    answers: parseAnswers(booking.answers),
    eventTime: booking.eventTime,
    map,
  });
  const products = await prisma.product.findMany({
    select: {
      currency: true,
      id: true,
      name: true,
      unit: true,
      unitPriceMinor: true,
    },
    where: {
      archivedAt: null,
      id: { in: quote.lines.map((line) => line.productId) },
      organizationId,
    },
  });
  const byId = new Map(products.map((product) => [product.id, product]));
  const lines = quote.lines.flatMap((line) => {
    const product = byId.get(line.productId);
    return product ? [{ ...line, product }] : [];
  });
  const currency =
    lines[0]?.product.currency ?? (await defaultCurrency(organizationId));
  return {
    cautionMinor: quote.cautionMinor,
    configured: map.rules.length > 0 || map.cautionMinor !== null,
    currency,
    lines,
    unmatched: quote.unmatched,
  };
}

export type BookingRequestQuote = NonNullable<
  Awaited<ReturnType<typeof quoteBookingRequest>>
>;
