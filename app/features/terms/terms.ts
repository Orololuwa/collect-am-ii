import { z } from "zod";

z.config({ jitless: true });

export const MAX_TERMS_CLAUSES = 100;
export const MAX_CLAUSE_HEADING = 200;
export const MAX_CLAUSE_BODY = 5000;
export const MAX_KEY_POINTS = 2000;

/** One numbered clause of a set of terms. */
export type TermsClause = { heading: string; body: string };

const clauseSchema = z.object({
  body: z.string().trim().max(MAX_CLAUSE_BODY),
  heading: z.string().trim().max(MAX_CLAUSE_HEADING),
});

/** Reads stored clauses, ignoring anything malformed. */
export function parseClauses(value: unknown): TermsClause[] {
  const parsed = z.array(clauseSchema).safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** What a set of terms says, as saved from the editor. */
export const termsContentSchema = z.object({
  clauses: z
    .array(clauseSchema)
    .transform((clauses) =>
      clauses.filter((clause) => clause.heading || clause.body),
    )
    .pipe(
      z
        .array(clauseSchema)
        .min(1, { message: "terms:editor.errors.noClauses" })
        .max(MAX_TERMS_CLAUSES, {
          message: "terms:editor.errors.tooManyClauses",
        }),
    )
    .refine((clauses) => clauses.every((clause) => clause.body), {
      message: "terms:editor.errors.emptyClause",
    }),
  keyPoints: z
    .string()
    .trim()
    .max(MAX_KEY_POINTS, { message: "terms:editor.errors.keyPointsTooLong" }),
  name: z
    .string()
    .trim()
    .min(1, { message: "terms:editor.errors.nameRequired" })
    .max(100, { message: "terms:editor.errors.nameTooLong" }),
});

export type TermsContent = z.infer<typeof termsContentSchema>;

/** Whether two wordings say the same thing, so saving needn't add a version. */
export function sameWording(
  a: { keyPoints: string; clauses: TermsClause[] },
  b: { keyPoints: string; clauses: TermsClause[] },
) {
  return (
    a.keyPoints.trim() === b.keyPoints.trim() &&
    a.clauses.length === b.clauses.length &&
    a.clauses.every(
      (clause, index) =>
        clause.heading.trim() === b.clauses[index]?.heading.trim() &&
        clause.body.trim() === b.clauses[index]?.body.trim(),
    )
  );
}

/**
 * A numbered line: "1. Booking", "2) Deposit", "3.1 Delays", "Clause 4".
 * The number needs its punctuation, so a wrapped line that happens to start
 * with a number ("10 minutes after…") isn't taken for a new clause.
 */
const NUMBERED_HEADING =
  /^\s*(?:clause\s+\d+(?:\.\d+)*[.):]?|\d+(?:\.\d+)*[.)])\s+(.+?)\s*$/i;
const BULLET = /^\s*[•●▪◦*–-]\s+/;
const PAGE_MARKER = /^\s*\[Page \d+\]\s*$/i;
const KEY_POINTS_HEADING =
  /^\s*(key points( at a glance)?|at a glance|in brief|summary|highlights|the key terms)\s*:?\s*$/i;
/** Where a document's sign-off starts: customers accept in the deal room. */
const ACCEPTANCE_HEADING =
  /^\s*(customer acceptance|acceptance|acceptance and signature|signatures?|sign here|agreed and accepted|declaration)\s*:?\s*$/i;
const ENDS_SENTENCE = /[.!?:]["'”’)\]]?$/;

/**
 * Lines from a PDF or pasted text, wrapped at the page width, put back into
 * paragraphs: a line that doesn't end a sentence carries on into the next.
 * Bullets start their own line; paragraphs are separated by a blank line.
 */
function rejoinLines(lines: string[]) {
  const paragraphs: string[] = [];
  let current = "";
  const flush = () => {
    if (current.trim()) paragraphs.push(current.trim());
    current = "";
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
    } else if (BULLET.test(line)) {
      flush();
      current = `• ${line.replace(BULLET, "")}`;
    } else if (current && !ENDS_SENTENCE.test(current)) {
      current += ` ${line}`;
    } else {
      flush();
      current = line;
    }
  }
  flush();
  // Bullets stay on consecutive lines; other paragraphs get a blank line.
  return paragraphs.reduce(
    (text, paragraph, index) =>
      index === 0
        ? paragraph
        : `${text}${paragraph.startsWith("• ") && paragraphs[index - 1]?.startsWith("• ") ? "\n" : "\n\n"}${paragraph}`,
    "",
  );
}

/** "3" for "3. Delays", "3.1 Notice" or "Clause 3". */
function clauseNumber(line: string) {
  return Number(/^\s*(?:clause\s+)?(\d+)/i.exec(line)?.[1] ?? Number.NaN);
}

/**
 * The lines that start a clause. After the first, a numbered line that
 * follows a sentence still being written is the document's line wrapping
 * ("… additional performance time (clause" then "4) and any other …"),
 * unless it's the next clause's number with a heading after it.
 */
function clauseStarts(lines: readonly string[]) {
  const starts: number[] = [];
  let current: number | null = null;
  /** The last line with text, and whether it was a clause's own line. */
  let previous = { text: "", start: false };
  lines.forEach((line, index) => {
    const text = line.trim();
    if (!text) {
      // A blank line ends what came before it, like a full stop.
      previous = { start: false, text: "" };
      return;
    }
    let start = false;
    if (NUMBERED_HEADING.test(line)) {
      const midSentence =
        current !== null &&
        previous.text !== "" &&
        !previous.start &&
        !BULLET.test(previous.text) &&
        !ENDS_SENTENCE.test(previous.text);
      const words = NUMBERED_HEADING.exec(line)?.[1] ?? "";
      const nextHeading =
        current !== null &&
        clauseNumber(line) === current + 1 &&
        words.length <= 80 &&
        !ENDS_SENTENCE.test(words);
      if (!midSentence || nextHeading) {
        starts.push(index);
        current = clauseNumber(line);
        start = true;
      }
    }
    previous = { start, text };
  });
  return starts;
}

/** Terms read from a document or pasted text, for the member to check. */
export type TermsDraft = {
  /** The document's title, when it starts with one. */
  name: string;
  keyPoints: string;
  clauses: TermsClause[];
  /** Introduction text before the clauses, which isn't kept. */
  leftOutIntro: boolean;
  /** A signature or acceptance section at the end, which isn't kept. */
  leftOutAcceptance: boolean;
};

/**
 * Reads terms from a document's text or pasted text:
 * - each numbered line ("1.", "2)", "Clause 3") starts a clause and, when
 *   short, is its heading; the lines under it are its body, with the
 *   document's line wrapping undone;
 * - a "Key points" list before the clauses becomes the key points;
 * - the first line is the name when it looks like a title;
 * - a signature or "Customer acceptance" section at the end is left out,
 *   since customers accept in the deal room.
 * Without any numbered lines, each paragraph becomes a clause.
 */
export function parseTermsDocument(text: string): TermsDraft {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => !PAGE_MARKER.test(line));
  const headings = clauseStarts(lines);
  const firstLine = lines.find((line) => line.trim())?.trim() ?? "";
  const name =
    firstLine.length <= 100 &&
    !ENDS_SENTENCE.test(firstLine) &&
    !NUMBERED_HEADING.test(firstLine)
      ? firstLine
      : "";

  if (headings.length === 0) {
    const clauses = rejoinLines(lines)
      .split(/\n\s*\n/)
      .map((body) => body.trim())
      .filter(Boolean)
      .map((body) => ({ body, heading: "" }));
    return {
      clauses,
      keyPoints: "",
      leftOutAcceptance: false,
      leftOutIntro: false,
      name: "",
    };
  }

  const preamble = lines.slice(0, headings[0]);
  const keyPointsAt = preamble.findIndex((line) =>
    KEY_POINTS_HEADING.test(line),
  );
  const keyPoints =
    keyPointsAt >= 0 ? rejoinLines(preamble.slice(keyPointsAt + 1)) : "";
  const introLines = preamble
    .slice(0, keyPointsAt >= 0 ? keyPointsAt : undefined)
    .filter((line) => line.trim() && line.trim() !== name);

  let leftOutAcceptance = false;
  const clauses = headings.map((start, index) => {
    let end = headings[index + 1] ?? lines.length;
    if (index === headings.length - 1) {
      const signOff = lines
        .slice(start + 1, end)
        .findIndex((line) => ACCEPTANCE_HEADING.test(line));
      if (signOff >= 0) {
        end = start + 1 + signOff;
        leftOutAcceptance = true;
      }
    }
    const words = NUMBERED_HEADING.exec(lines[start] ?? "")?.[1] ?? "";
    // A short numbered line is a heading; a long one is a clause written on
    // one line ("1. The customer agrees …"), so it starts the body.
    const isHeading = words.length <= 80 && !ENDS_SENTENCE.test(words);
    const body = rejoinLines([
      ...(isHeading ? [] : [words]),
      ...lines.slice(start + 1, end),
    ]);
    return { body, heading: isHeading ? words : "" };
  });

  return {
    clauses: clauses.filter((clause) => clause.heading || clause.body),
    keyPoints,
    leftOutAcceptance,
    leftOutIntro: introLines.length > 0,
    name,
  };
}
