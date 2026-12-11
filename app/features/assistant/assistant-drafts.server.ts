import { z } from "zod";

import { AssistantToolError } from "./assistant-tool";
import { resolveTemplateChoice } from "./template-choices.server";
import type { DealDocumentType } from "~/features/deals/deal-documents";
import { DOCUMENT_TYPE_NAMES } from "~/features/deals/deal-emails.server";
import { dueDateFor } from "~/features/deals/deal-engine.server";
import type { DealLineItem } from "~/features/deals/deal-items";
import {
  calculateDealTotals,
  lineNetMinor,
  MAX_DEAL_ITEMS,
  MAX_ITEM_DESCRIPTION_LENGTH,
  MAX_ITEM_NAME_LENGTH,
  MAX_ITEM_QUANTITY,
} from "~/features/deals/deal-items";
import { dealItemSchema } from "~/features/deals/deals-schemas";
import type { TemplateChoice } from "~/features/deals/document-mapping.server";
import {
  buildDocumentGlobalStyles,
  buildDocumentSections,
  lookTemplateOf,
  renderDocumentHtml,
  resolveDocumentTemplate,
} from "~/features/deals/document-mapping.server";
import { eventDateTime } from "~/features/deals/event-time";
import { documentLookFor } from "~/features/documents/letterhead-render.server";
import { defaultCurrency } from "~/features/products/default-currency.server";
import {
  majorToMinorUnits,
  minorUnitsToMajorString,
} from "~/features/products/products-format";
import { COMMON_CURRENCIES } from "~/features/templates/shared/common-currencies";
import { WORKFLOW_DOCUMENT_TYPES } from "~/features/workflows/workflow-steps";
import type { Customer, WorkflowStep } from "~/generated/client";
import { prisma } from "~/utils/database.server";

z.config({ jitless: true });

const currencyCodes = COMMON_CURRENCIES.map((currency) => currency.code) as [
  string,
  ...string[],
];

/** Document types that carry a due or "valid until" date. */
const DATED_TYPES: ReadonlySet<DealDocumentType> = new Set([
  "estimate",
  "invoice",
  "quote",
]);

export const draftItemInputSchema = z.object({
  caution: z
    .boolean()
    .optional()
    .describe(
      "Marks the refundable caution (security deposit) line, settled after the event with any deductions. At most one per draft.",
    ),
  description: z
    .string()
    .trim()
    .max(MAX_ITEM_DESCRIPTION_LENGTH)
    .optional()
    .describe("Extra detail shown under the line's name."),
  discountPercent: z
    .number()
    .min(0)
    .max(100)
    .optional()
    .describe("Discount on this line, in percent. Defaults to 0."),
  name: z
    .string()
    .trim()
    .min(1)
    .max(MAX_ITEM_NAME_LENGTH)
    .optional()
    .describe("Required unless productId is given."),
  productId: z
    .string()
    .min(1)
    .optional()
    .describe(
      "A product id from search_products. Fills in the name, unit, price and tax unless they're given here.",
    ),
  quantity: z.number().positive().max(MAX_ITEM_QUANTITY),
  taxPercent: z
    .number()
    .min(0)
    .max(100)
    .optional()
    .describe("Tax rate in percent, e.g. 7.5. Defaults to the product's."),
  unit: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .optional()
    .describe('What one unit is, e.g. "item", "hour", "night".'),
  unitPrice: z
    .number()
    .min(0)
    .optional()
    .describe(
      "Price of one unit in major units (naira, not kobo), e.g. 850000. Required unless productId is given.",
    ),
});

export const draftInputSchema = z.object({
  currency: z
    .enum(currencyCodes)
    .optional()
    .describe(
      "ISO currency code. Defaults to the products' currency, else the one most of the catalogue uses.",
    ),
  customerId: z
    .string()
    .min(1)
    .describe("From find_customers or create_customer."),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .describe(
      "YYYY-MM-DD. Invoices: when payment is due. Quotes and estimates: valid until. Defaults to the workflow step's terms.",
    ),
  eventDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .describe(
      "YYYY-MM-DD. The day of the event the deal is for, when there is one. Invoices due before the event are timed from it, and a caution is settled after it. Leave out for a booking: its date is used.",
    ),
  eventTime: z
    .string()
    .regex(/^\d{1,2}:\d{2}$/)
    .optional()
    .describe("HH:MM, 24-hour. When the event starts; needs eventDate."),
  items: z.array(draftItemInputSchema).min(1).max(MAX_DEAL_ITEMS),
  templateId: z
    .string()
    .min(1)
    .optional()
    .describe(
      "An id from list_templates' choices for this type: one of the business's templates, or a built-in design (design:…), which is added to their templates when used. Leave out to use the workflow step's template or the organization's default.",
    ),
  title: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe('The deal\'s name, e.g. "Hall booking, 14 December".'),
  workflowId: z
    .string()
    .min(1)
    .describe(
      "From list_workflows. Its first step must send a document; that document is the one drafted.",
    ),
  bookingId: z
    .string()
    .min(1)
    .optional()
    .describe(
      "When drafting for a booking request: its bookingId from [Page context].",
    ),
});

export type DraftInput = z.output<typeof draftInputSchema>;

/** Exactly what confirming starts and sends. */
export type SendDocumentDeal = {
  workflowId: string;
  customerId: string;
  title: string;
  currency: string;
  items: DealLineItem[];
  /** Only when one was picked for this draft. */
  templateId: string | null;
  /** YYYY-MM-DD, only when one was asked for. */
  dueDate: string | null;
  /** When the event happens (ISO), from the input or the booking. */
  eventAt?: string | null;
};

/**
 * Stored on the pending action. `input` is kept so a revision can change one
 * field and rebuild the rest; `deal` is what runs on confirm.
 */
export type SendDocumentPayload = {
  input: DraftInput;
  deal: SendDocumentDeal;
};

function money(amountMinor: number, currency: string) {
  return minorUnitsToMajorString(amountMinor, currency);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** Noon UTC, so the date reads the same in every timezone. */
export function dateOnlyToDate(date: string) {
  return new Date(`${date}T12:00:00Z`);
}

async function loadWorkflow(organizationId: string, workflowId: string) {
  const workflow = await prisma.workflow.findFirst({
    include: { steps: { orderBy: { position: "asc" } } },
    where: { archivedAt: null, id: workflowId, organizationId },
  });
  if (!workflow) {
    throw new AssistantToolError(
      "workflowNotFound",
      "There's no active workflow with that id. Call list_workflows.",
    );
  }
  const [firstStep] = workflow.steps;
  const type = firstStep?.documentType as DealDocumentType | null | undefined;
  if (
    !firstStep ||
    firstStep.kind !== "document" ||
    !type ||
    !(WORKFLOW_DOCUMENT_TYPES as readonly string[]).includes(type)
  ) {
    throw new AssistantToolError(
      "workflowDoesNotStartWithDocument",
      `"${workflow.name}" doesn't start by sending a document, so there's nothing to draft. Pick another workflow.`,
    );
  }
  return { firstStep, type, workflow };
}

async function loadCustomer(organizationId: string, customerId: string) {
  const customer = await prisma.customer.findFirst({
    where: { archivedAt: null, id: customerId, organizationId },
  });
  if (!customer) {
    throw new AssistantToolError(
      "customerNotFound",
      "There's no active customer with that id. Call find_customers.",
    );
  }
  return customer;
}

async function resolveItems(
  organizationId: string,
  inputs: DraftInput["items"],
  requestedCurrency: string | undefined,
) {
  const productIds = [
    ...new Set(inputs.flatMap((item) => item.productId ?? [])),
  ];
  const products = new Map(
    (productIds.length > 0
      ? await prisma.product.findMany({
          where: { archivedAt: null, id: { in: productIds }, organizationId },
        })
      : []
    ).map((product) => [product.id, product]),
  );
  for (const id of productIds) {
    if (!products.has(id)) {
      throw new AssistantToolError(
        "productNotFound",
        "One of the products isn't in the catalogue. Call search_products.",
        { productId: id },
      );
    }
  }

  const firstProduct = inputs.find((item) => item.productId)?.productId;
  const currency =
    requestedCurrency ??
    (firstProduct ? products.get(firstProduct)?.currency : undefined) ??
    (await defaultCurrency(organizationId));

  const items = inputs.map((input, index): DealLineItem => {
    const product = input.productId ? products.get(input.productId) : null;
    if (product && product.currency !== currency) {
      throw new AssistantToolError(
        "currencyMismatch",
        `"${product.name}" is priced in ${product.currency}, but this draft is in ${currency}. Use one currency, or give this line its own unitPrice.`,
        { index, productCurrency: product.currency },
      );
    }
    const name = input.name ?? product?.name;
    if (!name || (input.unitPrice === undefined && !product)) {
      throw new AssistantToolError(
        "itemIncomplete",
        "A line without a productId needs a name and a unitPrice.",
        { index },
      );
    }
    return {
      ...(input.caution ? { caution: true } : {}),
      description: input.description ?? product?.description ?? "",
      discountBps: Math.round((input.discountPercent ?? 0) * 100),
      name,
      productId: product?.id ?? null,
      quantity: input.quantity,
      taxRateBps:
        input.taxPercent !== undefined
          ? Math.round(input.taxPercent * 100)
          : (product?.taxRateBps ?? 0),
      unit: input.unit ?? product?.unit ?? "item",
      unitPriceMinor:
        input.unitPrice !== undefined
          ? majorToMinorUnits(String(input.unitPrice), currency)
          : (product?.unitPriceMinor ?? 0),
    };
  });

  // The same rules the deal form applies to its lines.
  const checked = z.array(dealItemSchema).safeParse(items);
  if (!checked.success) {
    throw new AssistantToolError(
      "itemsInvalid",
      "Some lines are out of range (quantity, price, tax or length).",
      {
        issues: checked.error.issues.map((issue) => ({
          message: issue.message,
          path: issue.path.join("."),
        })),
      },
    );
  }
  return { currency, items: checked.data as DealLineItem[] };
}

async function checkTemplate(
  organizationId: string,
  templateId: string,
  type: DealDocumentType,
) {
  const template = await prisma.template.findFirst({
    select: { id: true, type: true },
    where: { id: templateId, organizationId },
  });
  if (!template) {
    throw new AssistantToolError(
      "templateNotFound",
      "There's no template with that id. Call list_templates.",
    );
  }
  if (template.type !== type) {
    throw new AssistantToolError(
      "templateWrongType",
      `That template is for ${template.type} documents, but this workflow starts with ${type}.`,
      { expectedType: type, templateType: template.type },
    );
  }
}

function describeTemplateChoice({
  choice,
  picked,
  step,
  workflowName,
  label,
}: {
  choice: TemplateChoice;
  picked: boolean;
  step: WorkflowStep;
  workflowName: string;
  label: string;
}) {
  const lower = label.toLowerCase();
  switch (choice.source) {
    case "chosen":
      return picked
        ? "Picked for this draft."
        : `Set on the "${step.name}" step of ${workflowName}.`;
    case "default":
      return `Your default ${lower} template.`;
    case "latest":
      return `Your most recently edited ${lower} template; none is set as default.`;
    case "builtIn":
      return `A built-in design; you have no ${lower} templates yet.`;
  }
}

/**
 * Turns the assistant's request into the exact deal to start, checking it the
 * way the deal form would and pricing the lines. Nothing is saved here.
 */
/**
 * When the deal's event happens: the date and time the assistant was given,
 * else the booking's, read in the business's time zone. Null when there's
 * no event, or the booking's date isn't one we can read.
 */
async function resolveEventAt(input: DraftInput, organizationId: string) {
  if (input.eventDate) {
    const at = eventDateTime(input.eventDate, input.eventTime ?? "");
    if (!at) {
      throw new AssistantToolError(
        "eventDateInvalid",
        `${input.eventDate} ${input.eventTime ?? ""} isn't a date and time. Use YYYY-MM-DD and HH:MM.`,
      );
    }
    return at;
  }
  if (input.eventTime) {
    throw new AssistantToolError(
      "eventDateMissing",
      "An event time needs an eventDate too.",
    );
  }
  if (!input.bookingId) return null;
  const booking = await prisma.bookingRequest.findFirst({
    select: { eventDate: true, eventTime: true },
    where: { id: input.bookingId, organizationId },
  });
  return booking ? eventDateTime(booking.eventDate, booking.eventTime) : null;
}

export async function resolveSendDocumentPayload(
  input: DraftInput,
  organizationId: string,
): Promise<SendDocumentPayload> {
  const [{ workflow, type }, customer] = await Promise.all([
    loadWorkflow(organizationId, input.workflowId),
    loadCustomer(organizationId, input.customerId),
  ]);
  const label = DOCUMENT_TYPE_NAMES[type];

  if (input.dueDate) {
    if (!DATED_TYPES.has(type)) {
      throw new AssistantToolError(
        "dueDateNotUsed",
        `${label}s don't have a due date. Leave dueDate out.`,
      );
    }
    if (input.dueDate < today()) {
      throw new AssistantToolError(
        "dueDateInPast",
        `${input.dueDate} has already passed. Ask for a later date.`,
      );
    }
  }
  // A built-in design picked by the member becomes one of their templates.
  const templateId = input.templateId
    ? await resolveTemplateChoice({
        organizationId,
        templateId: input.templateId,
        type,
      })
    : null;
  if (templateId) {
    await checkTemplate(organizationId, templateId, type);
  }

  const { currency, items } = await resolveItems(
    organizationId,
    input.items,
    input.currency,
  );
  const eventAt = await resolveEventAt(input, organizationId);
  return {
    deal: {
      currency,
      customerId: customer.id,
      dueDate: input.dueDate ?? null,
      eventAt: eventAt?.toISOString() ?? null,
      items,
      templateId,
      title: input.title ?? `${label} for ${customer.name}`.slice(0, 120),
      workflowId: workflow.id,
    },
    input,
  };
}

/**
 * Everything the draft card and preview show for a deal about to be started:
 * the document, its lines and totals in the deal's currency, its due date,
 * and which template it will use and why.
 */
export async function describeSendDocumentDeal(
  deal: SendDocumentDeal,
  organizationId: string,
) {
  const [{ workflow, firstStep, type }, customer] = await Promise.all([
    loadWorkflow(organizationId, deal.workflowId),
    loadCustomer(organizationId, deal.customerId),
  ]);
  const label = DOCUMENT_TYPE_NAMES[type];
  const template = await resolveDocumentTemplate({
    organizationId,
    templateId: deal.templateId ?? firstStep.templateId,
    type,
  });
  const issuedAt = new Date();
  const eventAt = deal.eventAt ? new Date(deal.eventAt) : null;
  const dueAt = deal.dueDate
    ? dateOnlyToDate(deal.dueDate)
    : dueDateFor(firstStep, issuedAt, eventAt);
  const { currency, items } = deal;
  const totals = calculateDealTotals(items);

  return {
    customer,
    dueAt,
    firstStep,
    issuedAt,
    summary: {
      currency,
      customer: {
        email: customer.email,
        id: customer.id,
        name: customer.name,
      },
      document: { label, type },
      dueDate: dueAt ? dueAt.toISOString().slice(0, 10) : null,
      eventAt: deal.eventAt ?? null,
      lines: items.map((item) => ({
        name: item.name,
        productId: item.productId,
        quantity: item.quantity,
        taxPercent: item.taxRateBps / 100,
        total: money(lineNetMinor(item), currency),
        unit: item.unit,
        unitPrice: money(item.unitPriceMinor, currency),
      })),
      template: {
        id: template.choice.id,
        name: template.choice.name,
        reason: describeTemplateChoice({
          choice: template.choice,
          label,
          picked: deal.templateId !== null,
          step: firstStep,
          workflowName: workflow.name,
        }),
      },
      title: deal.title,
      totals: {
        discount: money(totals.discountMinor, currency),
        subtotal: money(totals.subtotalMinor, currency),
        tax: money(totals.taxMinor, currency),
        total: money(totals.totalMinor, currency),
      },
      workflow: { id: workflow.id, name: workflow.name },
    },
    template,
    totals,
    type,
  };
}

export type SendDocumentDescription = Awaited<
  ReturnType<typeof describeSendDocumentDeal>
>;

/** The document as the customer would see it, for the card's preview. */
export async function renderSendDocumentPreview(
  deal: SendDocumentDeal,
  description: SendDocumentDescription,
  organization: {
    id: string;
    name: string;
    imageUrl: string;
    billingEmail: string;
  },
) {
  const { customer, template, type } = description;
  const sections = buildDocumentSections({
    content: {
      currency: deal.currency,
      dueAt: description.dueAt,
      issuedAt: description.issuedAt,
      items: deal.items,
      number: null,
      paymentTermsDays: description.firstStep.paymentTermsDays,
      totals: description.totals,
      type,
    },
    parties: { customer: customerParty(customer), organization },
    template,
  });
  const look = await documentLookFor({
    organization,
    organizationId: organization.id,
    template: lookTemplateOf(template, type),
  });
  return renderDocumentHtml(
    {
      colorPalette: look.colorPalette,
      globalStyles: buildDocumentGlobalStyles(
        { ...template, globalStyles: look.globalStyles },
        deal.currency,
      ),
      sections,
      type,
    },
    "preview",
    { letterhead: look.letterhead },
  );
}

function customerParty(customer: Customer) {
  return {
    billingAddress: customer.billingAddress,
    companyName: customer.companyName,
    email: customer.email,
    name: customer.name,
    phone: customer.phone,
    shippingAddress: customer.shippingAddress,
  };
}
