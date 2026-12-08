/**
 * Shapes shared by the assistant's server code and the chat in the browser.
 */

/** What a draft card shows about the document. Money is in major units. */
export type DraftSummary = {
  title: string;
  currency: string;
  customer: { id: string; name: string; email: string };
  document: { type: string; label: string };
  /** YYYY-MM-DD: due (invoices) or valid until (quotes, estimates). */
  dueDate: string | null;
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
  templateOptions: { id: string; name: string; isDefault: boolean }[];
  sent: { dealId: string; documentNumber: string | null } | null;
};

export type ToolStatus = "running" | "done" | "failed";

/** One entry in the chat as the member sees it. */
export type ChatItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string }
  | { kind: "tool"; id: string; name: string; status: ToolStatus }
  | { kind: "draft"; id: string; card: DraftCard };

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
  | { type: "error"; code: AssistantErrorCode }
  | { type: "done" };

/** What the member is looking at, sent with each message. */
export type PageContext = {
  type: "deal" | "customer" | "template" | "workflow";
  id: string;
};
