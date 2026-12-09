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

const NUMBERED_HEADING = /^\s*(?:clause\s+)?\d+(?:\.\d+)*[.)]?\s+(.+?)\s*$/i;

/**
 * Turns pasted terms into clauses. A line starting with a number ("1.",
 * "2)", "Clause 3") starts a clause and is its heading; the lines after it
 * are its body. Text before the first numbered line is ignored. Without any
 * numbered lines, each paragraph becomes a clause with no heading.
 */
export function parseTermsText(text: string): TermsClause[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const clauses: TermsClause[] = [];
  let current: { heading: string; body: string[] } | null = null;
  const finish = () => {
    if (current) {
      clauses.push({
        body: current.body
          .join("\n")
          .trim()
          .replace(/\n{3,}/g, "\n\n"),
        heading: current.heading,
      });
    }
  };

  for (const line of lines) {
    const heading = NUMBERED_HEADING.exec(line);
    // A short numbered line is a heading; a long one is a clause written on
    // one line ("1. The customer agrees …"), so it becomes the body.
    if (heading?.[1]) {
      finish();
      const words = heading[1];
      current =
        words.length <= 80 && !/[.!?]$/.test(words)
          ? { body: [], heading: words }
          : { body: [words], heading: "" };
    } else if (current) {
      current.body.push(line);
    }
  }
  finish();

  if (clauses.length > 0) {
    return clauses.filter((clause) => clause.heading || clause.body);
  }
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((body) => ({ body, heading: "" }));
}
