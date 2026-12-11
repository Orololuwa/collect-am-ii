import { z } from "zod";

import {
  draftRecordPayment,
  draftResendDocument,
  draftSendDocument,
  reviseSendDocumentDraft,
} from "./assistant-actions.server";
import {
  draftFromBooking,
  draftFromBookingInputSchema,
  getBookingRequest,
  getBookingRequestInputSchema,
  listBookingRequests,
  listBookingRequestsInputSchema,
} from "./assistant-bookings.server";
import {
  buildDocumentCard,
  getDealForAssistant,
  listDealsForAssistant,
} from "./assistant-deals.server";
import {
  listBusinessDocuments,
  readBusinessDocument,
  searchBusinessDocuments,
} from "./assistant-documents.server";
import { draftInputSchema } from "./assistant-drafts.server";
import {
  draftLetterheadChange,
  getLetterheadForAssistant,
  letterheadChangeInputSchema,
  readLetterheadLogoColors,
} from "./assistant-letterhead.server";
import type { AssistantToolDefinition } from "./assistant-model.server";
import {
  createTemplateFromDesign,
  draftCreateWorkflow,
  draftSetDefaultTemplate,
  listTemplateDesigns,
  listWorkflowSamples,
} from "./assistant-setup.server";
import type { AssistantTool, AssistantToolContext } from "./assistant-tool";
import {
  AssistantToolError,
  defineAssistantTool,
  toolInputJsonSchema,
} from "./assistant-tool";
import { templateChoices } from "./template-choices.server";
import {
  retrieveCustomerByPhoneFromDatabase,
  saveCustomerToDatabase,
} from "~/features/customers/customers-model.server";
import { normalizePhone } from "~/features/customers/phone";
import { DOCUMENT_TYPE_NAMES } from "~/features/deals/deal-emails.server";
import { PAYMENT_METHODS } from "~/features/deals/deals-constants";
import {
  hasBankDetails,
  PAYMENT_OPTIONS,
} from "~/features/deals/payment-options";
import {
  majorToMinorUnits,
  minorUnitsToMajorString,
} from "~/features/products/products-format";
import { COMMON_CURRENCIES } from "~/features/templates/shared/common-currencies";
import {
  MAX_CLAUSE_BODY,
  MAX_CLAUSE_HEADING,
  MAX_KEY_POINTS,
  MAX_TERMS_CLAUSES,
  parseClauses,
} from "~/features/terms/terms";
import { createTerms } from "~/features/terms/terms-model.server";
import { WORKFLOW_SAMPLE_KEYS } from "~/features/workflows/workflow-samples";
import type { Customer, Product, TemplateType } from "~/generated/client";
import { prisma } from "~/utils/database.server";

z.config({ jitless: true });

const currencyCodes = COMMON_CURRENCIES.map((currency) => currency.code) as [
  string,
  ...string[],
];

/** Document types deals send; templates of other types aren't listed. */
const DOCUMENT_TYPES = [
  "quote",
  "estimate",
  "invoice",
  "orderConfirmation",
  "salesOrder",
  "receipt",
] as const satisfies readonly TemplateType[];

const optionalText = (max: number) => z.string().trim().max(max).optional();

function customerView(customer: Customer) {
  return {
    billingAddress: customer.billingAddress,
    companyName: customer.companyName,
    email: customer.email,
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
  };
}

function productView(product: Product) {
  return {
    currency: product.currency,
    description: product.description,
    id: product.id,
    name: product.name,
    sku: product.sku,
    taxPercent: product.taxRateBps / 100,
    unit: product.unit,
    unitPrice: minorUnitsToMajorString(
      product.unitPriceMinor,
      product.currency,
    ),
  };
}

const findCustomers = defineAssistantTool({
  description:
    "Searches the organization's active customers by name, email, company or phone. Use it before drafting to get the customer's id. If several match, ask the member which one they mean.",
  effect: "read",
  input: z.object({
    limit: z.number().int().min(1).max(10).optional().default(5),
    query: z.string().trim().min(1).max(200),
  }),
  name: "find_customers",
  run: async ({ query, limit }, { organizationId }) => {
    const customers = await prisma.customer.findMany({
      orderBy: { name: "asc" },
      take: limit,
      where: {
        archivedAt: null,
        organizationId,
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { email: { contains: query, mode: "insensitive" } },
          { companyName: { contains: query, mode: "insensitive" } },
          { phone: { contains: query } },
        ],
      },
    });
    return { customers: customers.map(customerView) };
  },
});

const createCustomer = defineAssistantTool({
  description:
    "Adds a customer the member named who isn't in find_customers yet. Needs an email or a phone number; ask for one if you have neither. Without an email, documents are shared by link or download instead of emailed. Tell the member you added them.",
  effect: "write",
  input: z
    .object({
      billingAddress: optionalText(500),
      companyName: optionalText(200),
      email: z.email().trim().toLowerCase().max(254).optional(),
      name: z.string().trim().min(1).max(200),
      phone: optionalText(40),
    })
    .refine((input) => input.email || normalizePhone(input.phone ?? ""), {
      message: "Give an email or a phone number.",
    }),
  name: "create_customer",
  run: async (input, { organizationId }) => {
    const existing = input.email
      ? await prisma.customer.findFirst({
          where: { email: input.email, organizationId },
        })
      : await retrieveCustomerByPhoneFromDatabase({
          organizationId,
          phone: input.phone ?? "",
        });
    if (existing) {
      throw new AssistantToolError(
        "customerExists",
        existing.archivedAt
          ? "A customer with that email or phone exists but is archived. Ask the member to restore them on the Customers page."
          : "A customer with that email or phone already exists. Use them instead.",
        { customer: customerView(existing) },
      );
    }
    const customer = await saveCustomerToDatabase({ ...input, organizationId });
    return { created: true, customer: customerView(customer) };
  },
});

const updateCustomer = defineAssistantTool({
  description:
    "Changes a customer's details. Only the fields you pass change. Tell the member what you changed.",
  effect: "write",
  input: z.object({
    billingAddress: optionalText(500),
    companyName: optionalText(200),
    customerId: z.string().min(1),
    email: z.email().trim().toLowerCase().max(254).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    phone: optionalText(40),
    shippingAddress: optionalText(500),
  }),
  name: "update_customer",
  run: async ({ customerId, ...changes }, { organizationId }) => {
    if (changes.email) {
      const clash = await prisma.customer.findFirst({
        where: {
          email: changes.email,
          id: { not: customerId },
          organizationId,
        },
      });
      if (clash) {
        throw new AssistantToolError(
          "customerExists",
          "Another customer already has that email.",
          { customer: customerView(clash) },
        );
      }
    }
    const { count } = await prisma.customer.updateMany({
      data: {
        ...changes,
        ...(changes.phone === undefined
          ? {}
          : { phoneNormalized: normalizePhone(changes.phone) }),
      },
      where: { archivedAt: null, id: customerId, organizationId },
    });
    if (count === 0) {
      throw new AssistantToolError(
        "customerNotFound",
        "There's no active customer with that id.",
      );
    }
    const customer = await prisma.customer.findUniqueOrThrow({
      where: { id: customerId },
    });
    return { customer: customerView(customer), updated: true };
  },
});

const searchProducts = defineAssistantTool({
  description:
    "Searches the active product catalogue by name, description or SKU, with prices in major units. Leave query out to list everything (up to limit).",
  effect: "read",
  input: z.object({
    currency: z.enum(currencyCodes).optional(),
    limit: z.number().int().min(1).max(25).optional().default(10),
    query: z.string().trim().max(200).optional(),
  }),
  name: "search_products",
  run: async ({ query, currency, limit }, { organizationId }) => {
    const products = await prisma.product.findMany({
      orderBy: { name: "asc" },
      take: limit,
      where: {
        archivedAt: null,
        organizationId,
        ...(currency ? { currency } : {}),
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { description: { contains: query, mode: "insensitive" } },
                { sku: { contains: query, mode: "insensitive" } },
              ],
            }
          : {}),
      },
    });
    return { products: products.map(productView) };
  },
});

const createProduct = defineAssistantTool({
  description:
    'Adds a product or service to the catalogue, e.g. when the member prices something new ("setup fee, 50,000"). Tell the member you added it.',
  effect: "write",
  input: z.object({
    currency: z.enum(currencyCodes),
    description: optionalText(1000),
    name: z.string().trim().min(1).max(200),
    taxPercent: z.number().min(0).max(100).optional().default(0),
    unit: z.string().trim().min(1).max(30).optional().default("item"),
    unitPrice: z.number().min(0).describe("In major units, e.g. 50000."),
  }),
  name: "create_product",
  run: async (input, { organizationId }) => {
    const product = await prisma.product.create({
      data: {
        currency: input.currency,
        description: input.description ?? "",
        name: input.name,
        organizationId,
        taxRateBps: Math.round(input.taxPercent * 100),
        unit: input.unit,
        unitPriceMinor: majorToMinorUnits(
          String(input.unitPrice),
          input.currency,
        ),
      },
    });
    return { created: true, product: productView(product) };
  },
});

const listWorkflows = defineAssistantTool({
  description:
    "Lists the organization's workflows and their steps. A deal follows one workflow, and its first document step is the document you draft. Pick the workflow whose first document matches what the member asked for; if several do, ask which one.",
  effect: "read",
  input: z.object({}),
  name: "list_workflows",
  run: async (_input, { organizationId }) => {
    const workflows = await prisma.workflow.findMany({
      include: {
        steps: {
          include: { template: { select: { id: true, name: true } } },
          orderBy: { position: "asc" },
        },
      },
      orderBy: { updatedAt: "desc" },
      where: { archivedAt: null, organizationId },
    });
    return {
      workflows: workflows.map((workflow) => {
        const [first] = workflow.steps;
        return {
          description: workflow.description,
          id: workflow.id,
          name: workflow.name,
          paymentOptions: workflow.paymentOptions,
          bankAccount: hasBankDetails(workflow)
            ? `${workflow.bankName}, ${workflow.bankAccountNumber}, ${workflow.bankAccountName}`
            : null,
          startsWith:
            first?.kind === "document" ? (first.documentType ?? null) : null,
          steps: workflow.steps.map((step) => ({
            documentType:
              step.kind === "receipt" ? "receipt" : step.documentType,
            kind: step.kind,
            name: step.name,
            paymentTermsDays: step.paymentTermsDays,
            requiresAcceptance: step.requiresAcceptance,
            template: step.template,
            validityDays: step.validityDays,
          })),
        };
      }),
    };
  },
});

const listTemplates = defineAssistantTool({
  description:
    "Lists the organization's document templates, optionally of one type, with which one is the default and which workflow steps use each. With a type it also returns `choices`: every template a document of that type can use, numbered in the order the draft card's picker shows them (the business's templates, then built-in designs). \"The second template\" means choices position 2. Pass a choice's id as templateId; a design is added to the business's templates when used.",
  effect: "read",
  input: z.object({ type: z.enum(DOCUMENT_TYPES).optional() }),
  name: "list_templates",
  run: async ({ type }, { organizationId }) => {
    const templates = await prisma.template.findMany({
      orderBy: [{ type: "asc" }, { isDefault: "desc" }, { updatedAt: "desc" }],
      select: {
        id: true,
        isDefault: true,
        name: true,
        type: true,
        updatedAt: true,
        workflowSteps: {
          select: { name: true, workflow: { select: { name: true } } },
          where: { workflow: { archivedAt: null } },
        },
      },
      where: { organizationId, type: type ?? { in: [...DOCUMENT_TYPES] } },
    });
    const choices = type
      ? (await templateChoices(organizationId, type)).map((choice, index) => ({
          id: choice.id,
          isDefault: choice.isDefault,
          kind: choice.kind,
          name: choice.name,
          position: index + 1,
        }))
      : undefined;
    return {
      ...(choices ? { choices } : {}),
      templates: templates.map((template) => ({
        id: template.id,
        isDefault: template.isDefault,
        lastEdited: template.updatedAt.toISOString().slice(0, 10),
        name: template.name,
        type: template.type,
        typeLabel:
          DOCUMENT_TYPE_NAMES[
            template.type as keyof typeof DOCUMENT_TYPE_NAMES
          ],
        usedBy: template.workflowSteps.map((step) => ({
          step: step.name,
          workflow: step.workflow.name,
        })),
      })),
    };
  },
});

const draftDocument = defineAssistantTool({
  description:
    "Drafts the first document of a new deal (a quote, invoice, …, decided by the workflow) for a customer, priced and rendered with the right template. Nothing is sent: the member reviews the draft card and presses Send. Call it once you know the customer, the workflow and the lines; ask about anything you'd otherwise have to guess.",
  effect: "draft",
  input: draftInputSchema,
  name: "draft_document",
  run: async (input, context) => await draftSendDocument(input, context),
});

const reviseDraft = defineAssistantTool({
  description:
    "Changes a draft from draft_document before it's sent: its lines (replaced as a whole), template, due date, title, currency, customer or workflow. Fields you leave out stay as they are; pass null for templateId or dueDate to go back to the workflow's.",
  effect: "draft",
  input: draftInputSchema.partial().extend({
    draftId: z.string().min(1),
    dueDate: draftInputSchema.shape.dueDate.unwrap().nullable().optional(),
    templateId: draftInputSchema.shape.templateId
      .unwrap()
      .nullable()
      .optional(),
  }),
  name: "revise_draft",
  run: async ({ draftId, ...changes }, context) =>
    await reviseSendDocumentDraft(draftId, changes, context),
});

const listDeals = defineAssistantTool({
  description:
    'Lists deals with their customer, current step, latest document and what\'s owed. For "who owes me?" pass owing: true: it returns only deals waiting for a payment, with the total owed per currency and which are overdue. Amounts are in major units.',
  effect: "read",
  input: z.object({
    customerId: z.string().min(1).optional(),
    limit: z.number().int().min(1).max(25).optional().default(10),
    owing: z
      .boolean()
      .optional()
      .default(false)
      .describe("Only open deals waiting for a payment."),
    query: z
      .string()
      .trim()
      .max(200)
      .optional()
      .describe("Matches the deal title or customer name."),
    status: z.enum(["open", "closed", "all"]).optional().default("open"),
  }),
  name: "list_deals",
  run: async (
    { customerId, limit, owing, query, status },
    { organizationId },
  ) =>
    await listDealsForAssistant({
      customerId,
      limit,
      organizationId,
      owingOnly: owing,
      query,
      status,
    }),
});

const getDeal = defineAssistantTool({
  description:
    "Shows one deal in full: every step with its status, each document's number, status, total and due date, payments so far and what's owed now.",
  effect: "read",
  input: z.object({ dealId: z.string().min(1) }),
  name: "get_deal",
  run: async ({ dealId }, { organizationId }) =>
    await getDealForAssistant({ dealId, organizationId }),
});

const shareDocument = defineAssistantTool({
  description:
    "Shows a card for a document that's already been sent, with a Download PDF button and the customer's link to the deal, so the member can share it themselves (WhatsApp, SMS, anywhere). Leave documentId out for the deal's latest sent document.",
  effect: "read",
  input: z.object({
    dealId: z.string().min(1),
    documentId: z.string().min(1).optional(),
  }),
  name: "share_document",
  run: async ({ dealId, documentId }, { organizationId }) =>
    await buildDocumentCard({ dealId, documentId, organizationId }),
});

const recordPayment = defineAssistantTool({
  description:
    "Prepares recording a payment the customer made outside CollectAm (cash, bank transfer, …) for the deal's current payment step. The amount is what that step is due; partial payments aren't supported yet. Nothing is recorded until the member confirms on the card; a receipt follows if the workflow has a receipt step.",
  effect: "draft",
  input: z.object({
    dealId: z.string().min(1),
    method: z.enum(PAYMENT_METHODS),
    reference: z
      .string()
      .trim()
      .max(200)
      .optional()
      .describe("E.g. the transfer reference, if the member gave one."),
  }),
  name: "record_payment",
  run: async (input, context) => await draftRecordPayment(input, context),
});

const resendDocument = defineAssistantTool({
  description:
    "Prepares emailing a sent document to the customer again. Nothing is sent until the member confirms on the card. Leave documentId out for the deal's latest sent document.",
  effect: "draft",
  input: z.object({
    dealId: z.string().min(1),
    documentId: z.string().min(1).optional(),
  }),
  name: "resend_document",
  run: async (input, context) => await draftResendDocument(input, context),
});

const listTemplateDesignsTool = defineAssistantTool({
  description:
    "Lists the built-in designs a new template of a type can start from, for create_template.",
  effect: "read",
  input: z.object({ type: z.enum(DOCUMENT_TYPES) }),
  name: "list_template_designs",
  run: async ({ type }) => ({ designs: listTemplateDesigns(type) }),
});

const createTemplate = defineAssistantTool({
  description:
    "Creates a template of a type from a built-in design (the first one when designId is left out). The business's first template of a type becomes its default. Tell the member it was added; they can restyle it on the Templates page.",
  effect: "write",
  input: z.object({
    designId: z.string().min(1).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    type: z.enum(DOCUMENT_TYPES),
  }),
  name: "create_template",
  run: async ({ type, designId, name }, { organizationId }) =>
    await createTemplateFromDesign({ designId, name, organizationId, type }),
});

const setDefaultTemplate = defineAssistantTool({
  description:
    "Prepares making a template the default for its type, so every future deal uses it unless its workflow step picks another. Nothing changes until the member confirms on the card.",
  effect: "draft",
  input: z.object({ templateId: z.string().min(1) }),
  name: "set_default_template",
  run: async (input, context) => await draftSetDefaultTemplate(input, context),
});

const getLetterhead = defineAssistantTool({
  description:
    "Shows the letterhead every document carries: its colours (main, accent, text), fonts, header style, logo size, the name and contact details it prints, and the footer, with the fonts and header styles it can take. saved is false until the member saves one; documents use it only after that.",
  effect: "read",
  input: z.object({}),
  name: "get_letterhead",
  run: async (_input, context) => await getLetterheadForAssistant(context),
});

const readLogoColors = defineAssistantTool({
  description:
    "Reads the strongest colours from the business's logo, most common first, with a suggested main and accent colour. Use it for \"use my logo's colours\", then pass the suggestion to update_letterhead.",
  effect: "read",
  input: z.object({}),
  name: "read_logo_colors",
  run: async (_input, context) => await readLetterheadLogoColors(context),
});

const updateLetterhead = defineAssistantTool({
  description:
    "Prepares a change to the letterhead: pass only the settings that change. Colours are hex. Nothing changes until the member confirms on the card; then new and draft documents use it, and sent ones keep theirs. Mention any warnings it returns.",
  effect: "draft",
  input: letterheadChangeInputSchema,
  name: "update_letterhead",
  run: async (input, context) => await draftLetterheadChange(input, context),
});

const listWorkflowSamplesTool = defineAssistantTool({
  description:
    'Lists the built-in workflow samples with their steps, e.g. "Simple invoice" (invoice, payment, receipt) or "Freelance or consulting job" (quote, invoice, payment, receipt). Use it when no existing workflow fits what the member wants to send.',
  effect: "read",
  input: z.object({}),
  name: "list_workflow_samples",
  run: async () => ({ samples: listWorkflowSamples() }),
});

const createWorkflow = defineAssistantTool({
  description:
    "Prepares creating a workflow from a built-in sample. Nothing is created until the member confirms on the card; a [CollectAm update] then gives its id, and you can draft with it. paymentTermsDays sets when the first invoice is due (null for no due date). paymentOptions limits how customers pay (default: all); the bank account is where bank transfers go, all three parts or none.",
  effect: "draft",
  input: z
    .object({
      bankAccountName: z.string().trim().min(1).max(120).optional(),
      bankAccountNumber: z
        .string()
        .trim()
        .regex(/^[0-9A-Za-z -]{4,40}$/)
        .optional(),
      bankName: z.string().trim().min(1).max(100).optional(),
      name: z.string().trim().min(1).max(120).optional(),
      paymentOptions: z
        .array(z.enum(PAYMENT_OPTIONS))
        .min(1)
        .max(PAYMENT_OPTIONS.length)
        .optional(),
      paymentTermsDays: z.number().int().min(0).max(365).nullable().optional(),
      sampleKey: z.enum(WORKFLOW_SAMPLE_KEYS as [string, ...string[]]),
    })
    .refine(
      (input) =>
        [input.bankName, input.bankAccountNumber, input.bankAccountName].filter(
          Boolean,
        ).length %
          3 ===
        0,
      { message: "Give the bank, account number and account name together." },
    ),
  name: "create_workflow",
  run: async (input, context) => await draftCreateWorkflow(input, context),
});

const listDocuments = defineAssistantTool({
  description:
    "Lists the documents the business uploaded for you (price lists, terms, policies): title, file name and size.",
  effect: "read",
  input: z.object({}),
  name: "list_documents",
  run: async (_input, { organizationId }) => ({
    documents: (await listBusinessDocuments(organizationId)).map(
      (document) => ({
        characters: document.characters,
        fileName: document.fileName,
        id: document.id,
        pages: document.pageCount,
        title: document.title,
        uploaded: document.createdAt.toISOString().slice(0, 10),
      }),
    ),
  }),
});

const searchDocuments = defineAssistantTool({
  description:
    "Searches the business's uploaded documents for passages about something (a price, a policy, terms) and returns the best matches with their document, page and offset. Use specific words. Quote what you use and name the document (and page, if given).",
  effect: "read",
  input: z.object({
    limit: z.number().int().min(1).max(10).optional().default(5),
    query: z.string().trim().min(1).max(200),
  }),
  name: "search_documents",
  run: async ({ query, limit }, { organizationId }) =>
    await searchBusinessDocuments({ limit, organizationId, query }),
});

const readDocument = defineAssistantTool({
  description:
    "Reads part of an uploaded document, starting at offset (from search_documents, or 0 for the start). Returns about 8,000 characters and the offset to continue from.",
  effect: "read",
  input: z.object({
    documentId: z.string().min(1),
    offset: z.number().int().min(0).optional().default(0),
  }),
  name: "read_document",
  run: async ({ documentId, offset }, { organizationId }) =>
    await readBusinessDocument({ documentId, offset, organizationId }),
});

/** Every tool the assistant can call, in the order it's shown them. */
const listTermsTool = defineAssistantTool({
  description:
    "Lists the business's terms and conditions: name, latest version, number of clauses and the workflows whose steps ask customers to accept them.",
  effect: "read",
  input: z.object({}),
  name: "list_terms",
  run: async (_input, { organizationId }) => {
    const terms = await prisma.terms.findMany({
      include: {
        versions: { orderBy: { version: "desc" }, take: 1 },
        workflowSteps: { select: { workflow: { select: { name: true } } } },
      },
      orderBy: { name: "asc" },
      where: { archivedAt: null, organizationId },
    });
    return {
      terms: terms.map((item) => ({
        clauses: parseClauses(item.versions[0]?.clauses).length,
        id: item.id,
        name: item.name,
        version: item.versions[0]?.version ?? null,
        workflows: [
          ...new Set(item.workflowSteps.map((step) => step.workflow.name)),
        ],
      })),
    };
  },
});

const createTermsTool = defineAssistantTool({
  description:
    "Saves a new set of terms and conditions from text the member pasted or a business document (read it in full with read_document first). Copy every clause word for word, in order: never shorten, reword, merge or invent clauses. keyPoints is a short summary, only if the source has one or the member asks. Tell the member it's saved and that they choose it on a workflow step that needs acceptance.",
  effect: "write",
  input: z.object({
    clauses: z
      .array(
        z.object({
          body: z.string().trim().min(1).max(MAX_CLAUSE_BODY),
          heading: z.string().trim().max(MAX_CLAUSE_HEADING).default(""),
        }),
      )
      .min(1)
      .max(MAX_TERMS_CLAUSES),
    keyPoints: z.string().trim().max(MAX_KEY_POINTS).optional().default(""),
    name: z.string().trim().min(1).max(100),
  }),
  name: "create_terms",
  run: async (input, { organizationId, userId }) => {
    const terms = await createTerms({ ...input, organizationId, userId });
    return {
      clauses: input.clauses.length,
      created: true,
      id: terms.id,
      name: terms.name,
      version: 1,
    };
  },
});

const listBookingRequestsTool = defineAssistantTool({
  description:
    'Lists booking requests from the business\'s connected forms, newest first: customer, phone, email, package, event date and time, venue and status. For "any new bookings?" leave status as "new".',
  effect: "read",
  input: listBookingRequestsInputSchema,
  name: "list_booking_requests",
  run: listBookingRequests,
});

const getBookingRequestTool = defineAssistantTool({
  description:
    "Shows one booking request in full: its details, every answer, its customer and form workflow, and the lines the form's pricing rules make of it (with the rule behind each, the caution, and answers no rule matched).",
  effect: "read",
  input: getBookingRequestInputSchema,
  name: "get_booking_request",
  run: getBookingRequest,
});

const draftFromBookingTool = defineAssistantTool({
  description:
    "Drafts the first document of a booking's form workflow for its customer, with the lines the form's pricing rules give, the refundable caution, the booking's event date, and any extraItems (such as transport the member priced). Nothing is sent: the member checks the card and presses Send. Prefer it over draft_document for bookings.",
  effect: "draft",
  input: draftFromBookingInputSchema,
  name: "draft_from_booking",
  run: draftFromBooking,
});

export const ASSISTANT_TOOLS: readonly AssistantTool[] = [
  findCustomers,
  createCustomer,
  updateCustomer,
  searchProducts,
  createProduct,
  listWorkflows,
  listTemplates,
  draftDocument,
  reviseDraft,
  listDeals,
  getDeal,
  shareDocument,
  recordPayment,
  resendDocument,
  listTemplateDesignsTool,
  createTemplate,
  setDefaultTemplate,
  listWorkflowSamplesTool,
  createWorkflow,
  getLetterhead,
  readLogoColors,
  updateLetterhead,
  listDocuments,
  searchDocuments,
  readDocument,
  listTermsTool,
  createTermsTool,
  listBookingRequestsTool,
  getBookingRequestTool,
  draftFromBookingTool,
];

const TOOLS_BY_NAME = new Map(ASSISTANT_TOOLS.map((tool) => [tool.name, tool]));

/** Runs a tool by name for one member of one organization. */
export async function runAssistantTool(
  name: string,
  input: unknown,
  context: AssistantToolContext,
) {
  const tool = TOOLS_BY_NAME.get(name);
  if (!tool) {
    return {
      error: { code: "unknownTool", message: `There's no tool named ${name}.` },
      ok: false as const,
    };
  }
  return await tool.execute(input, context);
}

/** The tool list in the Claude API's shape. Stable order, for caching. */
export function assistantToolDefinitions(): AssistantToolDefinition[] {
  return ASSISTANT_TOOLS.map((tool) => {
    const { $schema: _schema, ...schema } = toolInputJsonSchema(tool);
    return {
      description: tool.description,
      // Inputs stream as they're written; each tool validates its own input.
      eager_input_streaming: true,
      input_schema: schema as AssistantToolDefinition["input_schema"],
      name: tool.name,
    };
  });
}
