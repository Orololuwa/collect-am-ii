import { extractText } from "unpdf";

import { AssistantToolError } from "./assistant-tool";
import { prisma } from "~/utils/database.server";

/**
 * Business documents: price lists, terms and policies a business uploads for
 * the assistant to read. Only their text is kept. The assistant finds what it
 * needs with a keyword search and reads around it; no embeddings, since a
 * small business has a handful of documents.
 */

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
/** About 75,000 words, far more than a price list or policy. */
export const MAX_DOCUMENT_CHARS = 300_000;
export const MAX_DOCUMENTS_PER_ORGANIZATION = 50;
/** How much `read_document` returns at a time. */
export const READ_CHUNK_CHARS = 8000;

const TEXT_TYPES = new Set([
  "text/plain",
  "text/markdown",
  "text/csv",
  "text/x-markdown",
]);
const TEXT_EXTENSIONS = /\.(txt|md|markdown|csv)$/i;

export type DocumentUploadError =
  | "unsupportedType"
  | "unreadable"
  | "tooLarge"
  | "noText"
  | "tooLong"
  | "tooMany";

export class DocumentUploadProblem extends Error {
  readonly code: DocumentUploadError;
  constructor(code: DocumentUploadError) {
    super(code);
    this.code = code;
  }
}

function isPdf(file: File) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

function isText(file: File) {
  return TEXT_TYPES.has(file.type) || TEXT_EXTENSIONS.test(file.name);
}

/** The file's text; PDFs keep "[Page N]" markers so answers can cite pages. */
export async function extractDocumentText(file: File) {
  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new DocumentUploadProblem("tooLarge");
  }
  let text: string;
  let pageCount = 0;
  if (isPdf(file)) {
    let extracted: { totalPages: number; text: string[] };
    try {
      extracted = await extractText(new Uint8Array(await file.arrayBuffer()), {
        mergePages: false,
      });
    } catch (error) {
      // A damaged or password-protected PDF.
      console.error("Couldn't read the PDF:", error);
      throw new DocumentUploadProblem("unreadable");
    }
    const { totalPages, text: pages } = extracted;
    pageCount = totalPages;
    text = pages
      .map((page, index) => `[Page ${index + 1}]\n${page.trim()}`)
      .join("\n\n");
  } else if (isText(file)) {
    text = await file.text();
  } else {
    throw new DocumentUploadProblem("unsupportedType");
  }
  const withoutMarkers = text.replace(/\[Page \d+\]/g, "").trim();
  if (!withoutMarkers) {
    // Usually a scanned PDF: pictures of text, with no text in it.
    throw new DocumentUploadProblem("noText");
  }
  if (text.length > MAX_DOCUMENT_CHARS) {
    throw new DocumentUploadProblem("tooLong");
  }
  return {
    mimeType: isPdf(file) ? "application/pdf" : file.type || "text/plain",
    pageCount,
    text: text.replace(/\r\n?/g, "\n"),
  };
}

function titleFrom(fileName: string) {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
}

export async function saveBusinessDocument({
  organizationId,
  userId,
  file,
  title,
}: {
  organizationId: string;
  userId: string;
  file: File;
  title?: string;
}) {
  const count = await prisma.businessDocument.count({
    where: { organizationId },
  });
  if (count >= MAX_DOCUMENTS_PER_ORGANIZATION) {
    throw new DocumentUploadProblem("tooMany");
  }
  const extracted = await extractDocumentText(file);
  return await prisma.businessDocument.create({
    data: {
      fileName: file.name.slice(0, 200),
      mimeType: extracted.mimeType,
      organizationId,
      pageCount: extracted.pageCount,
      sizeBytes: file.size,
      text: extracted.text,
      title: (title?.trim() || titleFrom(file.name) || file.name).slice(0, 120),
      uploadedById: userId,
    },
  });
}

export async function listBusinessDocuments(organizationId: string) {
  const documents = await prisma.businessDocument.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      fileName: true,
      id: true,
      pageCount: true,
      sizeBytes: true,
      text: true,
      title: true,
    },
    where: { organizationId },
  });
  return documents.map(({ text, ...document }) => ({
    ...document,
    characters: text.length,
  }));
}

export async function deleteBusinessDocument({
  organizationId,
  documentId,
}: {
  organizationId: string;
  documentId: string;
}) {
  const { count } = await prisma.businessDocument.deleteMany({
    where: { id: documentId, organizationId },
  });
  return count > 0;
}

const STOP_WORDS = new Set(
  "a an and are as at be by do does for from how i in is it its me my of on or our so that the this to was we what when where which who why will with you your".split(
    " ",
  ),
);

function termsOf(query: string) {
  return [
    ...new Set(
      query
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((term) => term.length > 1 && !STOP_WORDS.has(term)),
    ),
  ];
}

type Passage = { start: number; end: number; page: number | null };

/** Splits text into passages of roughly a paragraph or two, keeping pages. */
function passagesOf(text: string, target = 900): Passage[] {
  const passages: Passage[] = [];
  let page: number | null = null;
  let start = 0;
  let cursor = 0;
  for (const block of text.split(/(\n\s*\n)/)) {
    const marker = /^\[Page (\d+)\]/.exec(block.trim());
    if (marker?.[1]) {
      if (cursor > start) passages.push({ end: cursor, page, start });
      page = Number(marker[1]);
      start = cursor;
    }
    cursor += block.length;
    if (cursor - start >= target) {
      passages.push({ end: cursor, page, start });
      start = cursor;
    }
  }
  if (cursor > start) passages.push({ end: cursor, page, start });
  return passages;
}

function count(haystack: string, needle: string) {
  let found = 0;
  let index = haystack.indexOf(needle);
  while (index >= 0) {
    found += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return found;
}

/**
 * The passages that best match the query across the organization's
 * documents: more of the query's words first, then how often they appear.
 */
export async function searchBusinessDocuments({
  organizationId,
  query,
  limit = 5,
}: {
  organizationId: string;
  query: string;
  limit?: number;
}) {
  const terms = termsOf(query);
  if (terms.length === 0) {
    throw new AssistantToolError(
      "emptyQuery",
      "Search with a few specific words, e.g. a product name or 'refund'.",
    );
  }
  const documents = await prisma.businessDocument.findMany({
    select: { id: true, text: true, title: true },
    where: { organizationId },
  });
  const phrase = query.toLowerCase().trim();
  const scored = documents.flatMap((document) =>
    passagesOf(document.text).map((passage) => {
      const body = document.text.slice(passage.start, passage.end);
      const lower = body.toLowerCase();
      const distinct = terms.filter((term) => lower.includes(term)).length;
      const hits = terms.reduce((sum, term) => sum + count(lower, term), 0);
      const exact = phrase.length > 3 && lower.includes(phrase) ? 5 : 0;
      return {
        documentId: document.id,
        offset: passage.start,
        page: passage.page,
        score: distinct * 10 + Math.min(hits, 20) + exact,
        text: body.trim(),
        title: document.title,
      };
    }),
  );
  const results = scored
    .filter((entry) => entry.score >= 10)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score: _score, ...entry }) => entry);
  return {
    documentsSearched: documents.length,
    results,
  };
}

/** A stretch of one document, for reading around a search result. */
export async function readBusinessDocument({
  organizationId,
  documentId,
  offset = 0,
}: {
  organizationId: string;
  documentId: string;
  offset?: number;
}) {
  const document = await prisma.businessDocument.findFirst({
    select: { id: true, pageCount: true, text: true, title: true },
    where: { id: documentId, organizationId },
  });
  if (!document) {
    throw new AssistantToolError(
      "documentNotFound",
      "There's no business document with that id. Call list_documents.",
    );
  }
  const start = Math.max(0, Math.min(offset, document.text.length));
  const end = Math.min(document.text.length, start + READ_CHUNK_CHARS);
  return {
    id: document.id,
    nextOffset: end < document.text.length ? end : null,
    pages: document.pageCount,
    text: document.text.slice(start, end),
    title: document.title,
    totalCharacters: document.text.length,
  };
}
