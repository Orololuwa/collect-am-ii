import { createId } from "@paralleldrive/cuid2";
import type { HttpHandler } from "msw";
import { HttpResponse, http } from "msw";

/*
A scripted stand-in for the Claude Messages API, for MOCKS=true and tests.
It walks the assistant's usual path with real tool calls: look up workflows,
products and customers, draft the document, then say so. Every reply is
marked "(Mock reply)".
*/

type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | {
      type: "tool_result";
      tool_use_id: string;
      content: unknown;
      is_error?: boolean;
    };

type Message = {
  role: "user" | "assistant" | "system";
  content: string | Block[];
};

function blocks(message: Message | undefined): Block[] {
  if (!message) return [];
  return typeof message.content === "string"
    ? [{ text: message.content, type: "text" }]
    : message.content;
}

function resultText(content: unknown) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part: { type?: string; text?: string }) => part.text ?? "")
      .join("");
  }
  return "";
}

function guessCustomerQuery(text: string) {
  const named = /\b(?:for|to|invoice|quote|bill)\s+([A-Z][\p{L}'-]+)/u.exec(
    text,
  );
  if (named?.[1]) return named[1];
  const capitalised = text
    .split(/\s+/)
    .slice(1)
    .find((word) => /^[A-Z][\p{L}'-]{2,}$/u.test(word));
  return capitalised ?? "a";
}

function guessQuantity(text: string) {
  const match =
    /\b(\d{1,4})\s*(?:x|×|units?|nights?|days?|hours?|pcs?)?\b/i.exec(text);
  return match?.[1] ? Number(match[1]) : 1;
}

function toolUse(name: string, input: unknown): Block {
  return { id: `toolu_${createId()}`, input, name, type: "tool_use" };
}

type Intent =
  | "owing"
  | "payment"
  | "resend"
  | "share"
  | "templates"
  | "defaultTemplate"
  | "createWorkflow"
  | "documents"
  | "draft";

function intentOf(text: string): Intent {
  if (/refund|polic|terms|warranty/i.test(text)) return "documents";
  if (/default/i.test(text) && /template/i.test(text)) return "defaultTemplate";
  if (/workflow/i.test(text) && /create|new|add|set up/i.test(text)) {
    return "createWorkflow";
  }
  if (/\bowe|outstanding/i.test(text)) return "owing";
  if (/\bpaid\b|payment|transfer/i.test(text)) return "payment";
  if (/resend|send .* again/i.test(text)) return "resend";
  if (/pdf|share|whatsapp|download/i.test(text)) return "share";
  if (/template/i.test(text)) return "templates";
  return "draft";
}

function customerQueryOf(text: string) {
  const query = guessCustomerQuery(text);
  return query === "a" ? undefined : query;
}

/** Decides the reply from the conversation so far. */
function scriptReply(messages: Message[]): Block[] {
  const last = messages.at(-1);
  const lastBlocks = blocks(last);
  const results = lastBlocks.filter((block) => block.type === "tool_result");
  const userText = [...messages]
    .reverse()
    .flatMap((message) =>
      message.role === "user"
        ? blocks(message).filter(
            (block): block is Extract<Block, { type: "text" }> =>
              block.type === "text" && !block.text.startsWith("["),
          )
        : [],
    )[0]?.text;

  const intent = intentOf(userText ?? "");
  if (results.length === 0) {
    const text = userText ?? "";
    if (intent === "documents") {
      return [
        { text: "(Mock reply) Let me check your documents.", type: "text" },
        toolUse("search_documents", { query: text }),
      ];
    }
    if (intent === "defaultTemplate") {
      return [toolUse("list_templates", {})];
    }
    if (intent === "createWorkflow") {
      return [toolUse("list_workflow_samples", {})];
    }
    if (intent === "templates") {
      return [
        { text: "(Mock reply) Let me check your templates.", type: "text" },
        toolUse("list_templates", {}),
      ];
    }
    if (intent === "owing") {
      return [
        { text: "(Mock reply) Let me check who owes you.", type: "text" },
        toolUse("list_deals", { owing: true }),
      ];
    }
    if (intent !== "draft") {
      return [
        { text: "(Mock reply) Let me find that deal.", type: "text" },
        toolUse("list_deals", {
          owing: intent === "payment",
          query: customerQueryOf(text),
          status: intent === "payment" ? "open" : "all",
        }),
      ];
    }
    return [
      {
        text: "(Mock reply) Let me check your workflows, products and customers.",
        type: "text",
      },
      toolUse("list_workflows", {}),
      toolUse("search_products", {}),
      toolUse("find_customers", { query: guessCustomerQuery(text) }),
    ];
  }

  // Which tool each result answers, from the assistant turn before it.
  const names = new Map(
    blocks(messages.at(-2)).flatMap((block) =>
      block.type === "tool_use" ? [[block.id, block.name] as const] : [],
    ),
  );
  const byName = new Map(
    results.map((block) => [
      names.get(block.type === "tool_result" ? block.tool_use_id : "") ?? "",
      block.type === "tool_result"
        ? {
            data: JSON.parse(resultText(block.content) || "{}"),
            error: block.is_error,
          }
        : null,
    ]),
  );

  const found = byName.get("search_documents");
  if (found) {
    const [best] = (found.data.results ?? []) as {
      title: string;
      page: number | null;
      text: string;
    }[];
    return [
      {
        text: best
          ? `(Mock reply) From "${best.title}"${best.page ? `, page ${best.page}` : ""}: ${best.text.slice(0, 160)}`
          : "(Mock reply) Your documents don't cover that.",
        type: "text",
      },
    ];
  }
  if (intent === "createWorkflow" && byName.get("list_workflow_samples")) {
    return [
      toolUse("create_workflow", {
        paymentTermsDays: null,
        sampleKey: "simpleInvoice",
      }),
    ];
  }
  if (intent === "defaultTemplate" && byName.get("list_templates")) {
    const templates = (byName.get("list_templates")?.data.templates ?? []) as {
      id: string;
      isDefault: boolean;
    }[];
    const candidate = templates.find((template) => !template.isDefault);
    return candidate
      ? [toolUse("set_default_template", { templateId: candidate.id })]
      : [
          {
            text: "(Mock reply) There's no other template to make the default.",
            type: "text",
          },
        ];
  }

  const finished =
    byName.get("set_default_template") ??
    byName.get("create_workflow") ??
    byName.get("record_payment") ??
    byName.get("resend_document") ??
    byName.get("share_document");
  if (finished) {
    return [
      {
        text: finished.error
          ? `(Mock reply) That didn't work: ${finished.data?.error?.message ?? "unknown error"}`
          : intent === "share"
            ? "(Mock reply) Here it is. Download the PDF or copy the customer's link to share it."
            : "(Mock reply) Check the card and confirm when you're ready.",
        type: "text",
      },
    ];
  }

  const dealList = byName.get("list_deals");
  if (dealList) {
    const { deals = [], totalOwed = [] } = dealList.data as {
      deals?: {
        id: string;
        title: string;
        customer: { name: string };
        owed: { amount: string; overdue: boolean } | null;
      }[];
      totalOwed?: { currency: string; amount: string }[];
    };
    if (intent === "owing") {
      return [
        {
          text:
            deals.length === 0
              ? "(Mock reply) Nobody owes you anything right now."
              : `(Mock reply) ${totalOwed
                  .map((total) => `${total.currency} ${total.amount}`)
                  .join(", ")} is outstanding:\n${deals
                  .map(
                    (deal) =>
                      `- ${deal.customer.name}: ${deal.owed?.amount ?? "0"}${deal.owed?.overdue ? " (overdue)" : ""}`,
                  )
                  .join("\n")}`,
          type: "text",
        },
      ];
    }
    const [deal] = deals;
    if (!deal) {
      return [
        { text: "(Mock reply) I couldn't find a matching deal.", type: "text" },
      ];
    }
    if (intent === "payment") {
      return [
        toolUse("record_payment", {
          dealId: deal.id,
          method: /cash/i.test(userText ?? "") ? "cash" : "bankTransfer",
        }),
      ];
    }
    return [
      toolUse(intent === "resend" ? "resend_document" : "share_document", {
        dealId: deal.id,
      }),
    ];
  }

  const draft = byName.get("draft_document") ?? byName.get("revise_draft");
  if (draft) {
    if (draft.error) {
      return [
        {
          text: `(Mock reply) That didn't work: ${draft.data?.error?.message ?? "unknown error"}`,
          type: "text",
        },
      ];
    }
    const { document, customer, totals, currency } = draft.data;
    return [
      {
        text: `(Mock reply) I drafted the ${String(document.label).toLowerCase()} for ${customer.name}, ${currency} ${totals.total} in total. Check the card and press Send when you're happy.`,
        type: "text",
      },
    ];
  }

  const templates = byName.get("list_templates");
  if (templates) {
    const list = (templates.data.templates ?? []) as {
      name: string;
      typeLabel: string;
      isDefault: boolean;
    }[];
    return [
      {
        text:
          list.length === 0
            ? "(Mock reply) You don't have any templates yet, so documents use the built-in designs."
            : `(Mock reply) You have:\n${list
                .map(
                  (entry) =>
                    `- ${entry.name} (${entry.typeLabel}${entry.isDefault ? ", default" : ""})`,
                )
                .join("\n")}`,
        type: "text",
      },
    ];
  }

  const workflows = (byName.get("list_workflows")?.data.workflows ?? []) as {
    id: string;
    name: string;
    startsWith: string | null;
  }[];
  const products = (byName.get("search_products")?.data.products ?? []) as {
    id: string;
  }[];
  const customers = (byName.get("find_customers")?.data.customers ?? []) as {
    id: string;
  }[];
  const workflow =
    workflows.find((entry) => entry.startsWith === "invoice") ??
    workflows.find((entry) => entry.startsWith);
  if (!workflow) {
    return [
      {
        text: "(Mock reply) You don't have a workflow that starts with a document yet. Create one on the Workflows page.",
        type: "text",
      },
    ];
  }
  if (!customers[0]) {
    return [
      {
        text: "(Mock reply) I couldn't find that customer. What's their name and email?",
        type: "text",
      },
    ];
  }
  const quantity = guessQuantity(userText ?? "");
  return [
    toolUse("draft_document", {
      customerId: customers[0].id,
      items: products[0]
        ? [{ productId: products[0].id, quantity }]
        : [{ name: "Service", quantity, unitPrice: 50_000 }],
      workflowId: workflow.id,
    }),
  ];
}

function sse(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function streamReply(content: Block[], model: string) {
  const usage = { input_tokens: 1200, output_tokens: 0 };
  const events: string[] = [
    sse("message_start", {
      message: {
        content: [],
        id: `msg_${createId()}`,
        model,
        role: "assistant",
        stop_reason: null,
        stop_sequence: null,
        type: "message",
        usage: {
          ...usage,
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 4800,
        },
      },
      type: "message_start",
    }),
  ];
  content.forEach((block, index) => {
    if (block.type === "text") {
      events.push(
        sse("content_block_start", {
          content_block: { text: "", type: "text" },
          index,
          type: "content_block_start",
        }),
      );
      for (const piece of block.text.match(/.{1,24}/gsu) ?? []) {
        events.push(
          sse("content_block_delta", {
            delta: { text: piece, type: "text_delta" },
            index,
            type: "content_block_delta",
          }),
        );
      }
    } else if (block.type === "tool_use") {
      events.push(
        sse("content_block_start", {
          content_block: {
            id: block.id,
            input: {},
            name: block.name,
            type: "tool_use",
          },
          index,
          type: "content_block_start",
        }),
        sse("content_block_delta", {
          delta: {
            partial_json: JSON.stringify(block.input),
            type: "input_json_delta",
          },
          index,
          type: "content_block_delta",
        }),
      );
    }
    events.push(
      sse("content_block_stop", { index, type: "content_block_stop" }),
    );
  });
  const usesTools = content.some((block) => block.type === "tool_use");
  events.push(
    sse("message_delta", {
      delta: {
        stop_reason: usesTools ? "tool_use" : "end_turn",
        stop_sequence: null,
      },
      type: "message_delta",
      usage: { output_tokens: 180 },
    }),
    sse("message_stop", { type: "message_stop" }),
  );

  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const event of events) controller.enqueue(encoder.encode(event));
      controller.close();
    },
  });
}

export const anthropicHandlers: Array<HttpHandler> = [
  http.post("https://api.anthropic.com/v1/messages", async ({ request }) => {
    const body = (await request.json()) as {
      messages: Message[];
      model: string;
    };
    const reply = scriptReply(body.messages);
    return new HttpResponse(streamReply(reply, body.model), {
      headers: { "Content-Type": "text/event-stream" },
    });
  }),
];
