import { z } from "zod";

z.config({ jitless: true });

/** The details CollectAm reads from a booking form's answers. */
export const BOOKING_FIELDS = [
  "customerName",
  "phone",
  "email",
  "eventDate",
  "eventTime",
  "venue",
  "package",
] as const;
export type BookingField = (typeof BOOKING_FIELDS)[number];

/** Which question (by the form's item id) holds each detail. */
export type BookingFieldMap = Partial<Record<BookingField, string>>;

export type BookingQuestion = { itemId: string; question: string };
export type BookingAnswer = BookingQuestion & { answer: string };

const fieldMapSchema = z.record(z.string(), z.unknown()).transform((value) =>
  Object.fromEntries(
    BOOKING_FIELDS.flatMap((field) => {
      const itemId = value[field];
      return typeof itemId === "string" && itemId ? [[field, itemId]] : [];
    }),
  ),
);

/** Reads a stored field map, ignoring anything that isn't one. */
export function parseFieldMap(value: unknown): BookingFieldMap {
  const parsed = fieldMapSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

const storedAnswersSchema = z.array(
  z.object({ answer: z.string(), itemId: z.string(), question: z.string() }),
);

/** Reads stored answers or questions, ignoring anything malformed. */
export function parseAnswers(value: unknown): BookingAnswer[] {
  const parsed = storedAnswersSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function parseQuestions(value: unknown): BookingQuestion[] {
  const parsed = z
    .array(z.object({ itemId: z.string(), question: z.string() }))
    .safeParse(value);
  return parsed.success ? parsed.data : [];
}

/**
 * Google Forms answers are a string, a list (checkboxes) or a list of lists
 * (grids). Stored as one line of text: "Red, Gold" or "Row 1: A; Row 2: B".
 */
export function answerText(answer: unknown): string {
  if (typeof answer === "string") {
    return answer.trim();
  }
  if (typeof answer === "number" || typeof answer === "boolean") {
    return String(answer);
  }
  if (Array.isArray(answer)) {
    return answer
      .map((part) =>
        Array.isArray(part)
          ? part.map(answerText).join(", ")
          : answerText(part),
      )
      .filter(Boolean)
      .join(Array.isArray(answer[0]) ? "; " : ", ");
  }
  return "";
}

/**
 * Patterns for guessing which question holds each detail, tried in order.
 * `avoid` keeps signature lines, on-site contacts and company addresses from
 * being taken for the customer's own details.
 */
const GUESSES: Record<BookingField, { match: RegExp; avoid?: RegExp }> = {
  customerName: {
    avoid:
      /signature|celebrant|representative|on-site|company|organisation|organization/i,
    match: /\b(full name|customer name|your name|contact person|name)\b/i,
  },
  email: { match: /e-?mail/i },
  eventDate: {
    avoid: /^\s*date\s*$/i,
    match:
      /\b(event date|date of (the )?event|booking date|proposed event date|date)\b/i,
  },
  eventTime: {
    avoid: /mascot appearance/i,
    match:
      /\b(preferred time|event time|start time|time of (the )?event|time)\b/i,
  },
  package: { match: /\bpackage\b/i },
  phone: {
    avoid: /on-site|contact person and phone/i,
    match: /\b(phone|whatsapp|mobile|telephone)\b/i,
  },
  venue: {
    avoid: /company address|e-?mail/i,
    match: /\b(venue|location|event address|full address)\b/i,
  },
};

/**
 * A first guess at the field map from the question titles. Each question is
 * used for at most one detail, and the first matching question wins, which
 * suits forms that ask for the customer's own details first.
 */
export function guessFieldMap(questions: BookingQuestion[]): BookingFieldMap {
  const used = new Set<string>();
  const map: BookingFieldMap = {};
  for (const field of BOOKING_FIELDS) {
    const { match, avoid } = GUESSES[field];
    const found = questions.find(
      ({ itemId, question }) =>
        !used.has(itemId) && match.test(question) && !avoid?.test(question),
    );
    if (found) {
      map[field] = found.itemId;
      used.add(found.itemId);
    }
  }
  return map;
}

export type BookingDetails = Record<BookingField, string>;

/** The details the field map points at, or "" where it points at nothing. */
export function extractBookingDetails(
  answers: BookingAnswer[],
  map: BookingFieldMap,
): BookingDetails {
  const byItem = new Map(
    answers.map((answer) => [answer.itemId, answer.answer]),
  );
  return Object.fromEntries(
    BOOKING_FIELDS.map((field) => {
      const itemId = map[field];
      return [field, itemId ? (byItem.get(itemId) ?? "") : ""];
    }),
  ) as BookingDetails;
}

/**
 * "19 Dec 2026" from the form's "2026-12-19", in the reader's language.
 * Anything that isn't a plain date is shown as the form sent it.
 */
export function formatBookingDate(date: string, locale: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  const [, year, month, day] = match;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))));
}

/** "19 Dec 2026 at 19:30", or whichever half the booking has. */
export function formatBookingWhen(
  booking: { eventDate: string; eventTime: string },
  locale: string,
  joiner = " · ",
) {
  return [formatBookingDate(booking.eventDate, locale), booking.eventTime]
    .filter(Boolean)
    .join(joiner);
}
