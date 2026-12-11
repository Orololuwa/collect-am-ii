/**
 * Shapes shared by the assistant's server code and the chat in the browser.
 */

import type { LetterheadSnapshot } from "~/features/documents/letterhead";

/** Tools whose result is a draft, shown as a draft card. */
export const DRAFT_TOOL_NAMES: ReadonlySet<string> = new Set([
  "draft_document",
  "draft_from_booking",
  "revise_draft",
]);

/** What a draft card shows about the document. Money is in major units. */
export type DraftSummary = {
  title: string;
  currency: string;
  customer: { id: string; name: string; email: string | null };
  document: { type: string; label: string };
  /** YYYY-MM-DD: due (invoices) or valid until (quotes, estimates). */
  dueDate: string | null;
  /** ISO: when the deal's event happens, if it has one. */
  eventAt?: string | null;
  lines: {
    name: string;
    productId: string | null;
    quantity: number;
    unit: string;
    unitPrice: string;
    taxPercent: number;
    total: string;
  }[];
  totals: { subtotal: string; discount: string; tax: string; total: string };
  template: { id: string | null; name: string; reason: string };
  workflow: { id: string; name: string };
};

/** A draft card as the chat shows it, current as of when it was loaded. */
export type DraftCard = {
  draftId: string;
  /**
   * `pending`: waiting for Send. `sent`, `cancelled`, `expired` as named.
   * `superseded`: an older card for a draft revised further down the chat.
   * `unavailable`: its customer or workflow has gone since.
   */
  status:
    | "pending"
    | "sent"
    | "cancelled"
    | "expired"
    | "superseded"
    | "unavailable";
  payloadHash: string;
  summary: DraftSummary;
  /** The business's templates, then built-in designs (`design:…` ids). */
  templateOptions: {
    id: string;
    name: string;
    isDefault: boolean;
    kind: "template" | "design";
  }[];
  sent: SentDocument | null;
};

/** How a sent document reached the customer. */
export type DocumentDelivery = "email" | "download";

/** A document once it's been issued from a draft. */
export type SentDocument = {
  dealId: string;
  documentId: string | null;
  documentNumber: string | null;
  delivery: DocumentDelivery;
  /** The customer's page for the deal, to share anywhere. */
  shareUrl: string | null;
};

/**
 * Something the assistant prepared on an existing deal that waits for the
 * member's go-ahead: recording a payment or resending a document.
 */
export type ActionCard = {
  actionId: string;
  kind: "recordPayment" | "resendDocument";
  status: "pending" | "done" | "cancelled" | "expired" | "unavailable";
  payloadHash: string;
  dealId: string;
  dealTitle: string;
  customer: { name: string; email: string | null };
  /** Payments: what's paid, how, and for which document. */
  payment: {
    amount: string;
    currency: string;
    method: string;
    reference: string;
    forDocument: string | null;
  } | null;
  /** Resends: the document going out again. */
  document: { label: string; number: string | null } | null;
  /** After a payment, the receipt it produced, if any. */
  receiptNumber: string | null;
};

/** Letterhead settings the assistant can change. */
export type LetterheadChangeField =
  | "mainColor"
  | "accentColor"
  | "textColor"
  | "headingFont"
  | "bodyFont"
  | "headerStyle"
  | "logoSize"
  | "displayName"
  | "tagline"
  | "address"
  | "phone"
  | "email"
  | "website"
  | "instagram"
  | "registrationNumber"
  | "footerText"
  | "footerContact"
  | "pageNumbers";

/** One setting before and after. "" accent follows the main colour. */
export type LetterheadChange = {
  field: LetterheadChangeField;
  from: string | boolean;
  to: string | boolean;
};

/**
 * A change to how the business works that waits for the member: making a
 * template the default, creating a workflow from a sample, or changing the
 * letterhead.
 */
export type SetupCard = {
  actionId: string;
  kind: "setDefaultTemplate" | "createWorkflow" | "updateLetterhead";
  status: "pending" | "done" | "cancelled" | "expired" | "unavailable";
  payloadHash: string;
  template: {
    id: string;
    name: string;
    typeLabel: string;
    /** The current default it takes over from. */
    replaces: string | null;
  } | null;
  workflow: {
    sampleKey: string;
    /** A custom name; the sample's own (translated) name when null. */
    name: string | null;
    /** Document types and step kinds, in order. */
    steps: string[];
    paymentTermsDays: number | null;
    /** How customers pay deals on it. */
    paymentOptions: string[];
    /** "GTBank · 0123456789", or null when none was given. */
    bankAccount: string | null;
    /** Set once it's been created. */
    createdId: string | null;
  } | null;
  letterhead: {
    changes: LetterheadChange[];
    /** The top of a document with the change made. */
    preview: LetterheadSnapshot;
  } | null;
};

/** An issued document to download or share, from a deal. */
export type DocumentCard = {
  dealId: string;
  dealTitle: string;
  documentId: string;
  label: string;
  number: string | null;
  status: string;
  customer: { name: string; email: string | null };
  currency: string;
  total: string;
  dueDate: string | null;
  shareUrl: string;
};

export type ToolStatus = "running" | "done" | "failed";

/** One entry in the chat as the member sees it. */
export type ChatItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string }
  | { kind: "tool"; id: string; name: string; status: ToolStatus }
  | { kind: "draft"; id: string; card: DraftCard }
  | { kind: "action"; id: string; card: ActionCard }
  | { kind: "document"; id: string; card: DocumentCard }
  | { kind: "setup"; id: string; card: SetupCard };

/**
 * Why a turn stopped early. `refused`: declined for safety reasons.
 * `tooManySteps`: hit the round limit. `unavailable`: the Claude API failed.
 */
export type AssistantErrorCode = "refused" | "tooManySteps" | "unavailable";

/** Streamed to the browser while a turn runs. */
export type AssistantEvent =
  | { type: "conversation"; id: string; title: string }
  | { type: "text"; text: string }
  | { type: "tool"; id: string; name: string; status: ToolStatus }
  | { type: "draft"; id: string; card: DraftCard }
  | { type: "action"; id: string; card: ActionCard }
  | { type: "document"; id: string; card: DocumentCard }
  | { type: "setup"; id: string; card: SetupCard }
  | { type: "error"; code: AssistantErrorCode }
  | { type: "done" };

/** What the member is looking at, sent with each message. */
export type PageContext = {
  type: "deal" | "customer" | "template" | "workflow" | "booking";
  id: string;
};
