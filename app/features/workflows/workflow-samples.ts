import type { WorkflowStepInput } from "./workflow-steps";

/** Step names in the samples; translated when a workflow is created. */
export const SAMPLE_STEP_NAMES = [
  "quote",
  "estimate",
  "orderConfirmation",
  "salesOrder",
  "invoice",
  "depositInvoice",
  "depositPayment",
  "balanceInvoice",
  "balancePayment",
  "finalInvoice",
  "finalPayment",
  "kickoffInvoice",
  "kickoffPayment",
  "bookingDepositInvoice",
  "bookingDeposit",
  "mobilisationInvoice",
  "mobilisationPayment",
  "completionInvoice",
  "completionPayment",
  "payment",
  "receipt",
  "bookingInvoice",
  "bookingPayment",
  "caution",
  "cautionReceipt",
  "cautionRefund",
] as const;
export type SampleStepName = (typeof SAMPLE_STEP_NAMES)[number];

export type SampleStep = Omit<WorkflowStepInput, "name" | "templateId"> & {
  stepName: SampleStepName;
};

/** The gallery's sections, each listing the kinds of business it suits. */
export const WORKFLOW_SAMPLE_CATEGORIES = {
  bookings: [
    "surpriseBooking",
    "surpriseBookingWithoutQuote",
    "eventCentreBooking",
    "shortLetStay",
  ],
  goods: ["retailOrder", "wholesaleOnCredit", "purchaseOrderSupply"],
  projects: ["constructionProject", "madeToOrder"],
  services: [
    "simpleInvoice",
    "freelanceJob",
    "agencyProject",
    "photographyBooking",
    "eventCatering",
  ],
} as const;
export type WorkflowSampleCategory = keyof typeof WORKFLOW_SAMPLE_CATEGORIES;
export const WORKFLOW_SAMPLE_CATEGORY_ORDER = [
  "services",
  "projects",
  "goods",
  "bookings",
] as const satisfies readonly WorkflowSampleCategory[];

export const WORKFLOW_SAMPLE_KEYS = WORKFLOW_SAMPLE_CATEGORY_ORDER.flatMap(
  (category) => WORKFLOW_SAMPLE_CATEGORIES[category],
);
export type WorkflowSampleKey =
  (typeof WORKFLOW_SAMPLE_CATEGORIES)[WorkflowSampleCategory][number];

const step = (
  stepName: SampleStepName,
  settings: Partial<Omit<SampleStep, "stepName">> & Pick<SampleStep, "kind">,
): SampleStep => ({
  advanceMode: "manual",
  carryForward: "items",
  depositPercentBps: null,
  documentType: null,
  paymentTermsDays: null,
  negotiable: false,
  requestsPurchaseOrder: false,
  requiresAcceptance: false,
  stepName,
  termsId: null,
  validityDays: null,
  dueBeforeEventHours: null,
  collectsCaution: false,
  ...settings,
});

const payment = (stepName: SampleStepName = "payment") =>
  step(stepName, { kind: "payment" });
const receipt = (stepName: SampleStepName = "receipt") =>
  step(stepName, { advanceMode: "automatic", kind: "receipt" });

/**
 * Settling a refundable caution once the date passes. The caution itself is a
 * line the organization adds to its quote or invoice.
 */
const cautionRefund = () => step("cautionRefund", { kind: "cautionRefund" });

const document = (
  stepName: SampleStepName,
  documentType: NonNullable<SampleStep["documentType"]>,
  settings: Partial<
    Omit<SampleStep, "stepName" | "kind" | "documentType">
  > = {},
) => step(stepName, { documentType, kind: "document", ...settings });

/** A share of the accepted document's total, invoiced straight away. */
const depositInvoice = (
  stepName: SampleStepName,
  percent: number,
  paymentTermsDays: number,
) =>
  document(stepName, "invoice", {
    advanceMode: "automatic",
    carryForward: "deposit",
    depositPercentBps: percent * 100,
    paymentTermsDays,
  });

/** What's left after the payments so far, sent when the business is ready. */
const balanceInvoice = (stepName: SampleStepName, paymentTermsDays: number) =>
  document(stepName, "invoice", { carryForward: "balance", paymentTermsDays });

/**
 * After the customer accepts: 70% of the price plus the refundable caution
 * to book, the 30% balance due a day before the event, then the caution
 * settled once it's over.
 */
const surpriseBookingPayments = () => [
  document("bookingInvoice", "invoice", {
    advanceMode: "automatic",
    carryForward: "deposit",
    collectsCaution: true,
    depositPercentBps: 7000,
    paymentTermsDays: 2,
  }),
  payment("bookingPayment"),
  receipt(),
  document("balanceInvoice", "invoice", {
    advanceMode: "automatic",
    carryForward: "balance",
    dueBeforeEventHours: 24,
    paymentTermsDays: 1,
  }),
  payment("balancePayment"),
  receipt(),
  cautionRefund(),
];

/**
 * How real businesses run a sale, from the first document to the last
 * receipt. Each one is valid (see `validateWorkflowSteps`).
 */
export const WORKFLOW_SAMPLES: Record<WorkflowSampleKey, SampleStep[]> = {
  simpleInvoice: [
    document("invoice", "invoice", { paymentTermsDays: 7 }),
    payment(),
    receipt(),
  ],
  agencyProject: [
    document("estimate", "estimate", {
      requiresAcceptance: true,
      validityDays: 30,
    }),
    depositInvoice("kickoffInvoice", 50, 7),
    payment("kickoffPayment"),
    receipt(),
    balanceInvoice("finalInvoice", 14),
    payment("finalPayment"),
    receipt(),
  ],
  constructionProject: [
    document("estimate", "estimate", {
      requiresAcceptance: true,
      validityDays: 30,
    }),
    depositInvoice("mobilisationInvoice", 40, 7),
    payment("mobilisationPayment"),
    receipt(),
    balanceInvoice("completionInvoice", 14),
    payment("completionPayment"),
    receipt(),
  ],
  surpriseBooking: [
    document("quote", "quote", { requiresAcceptance: true, validityDays: 3 }),
    ...surpriseBookingPayments(),
  ],
  surpriseBookingWithoutQuote: [
    document("orderConfirmation", "orderConfirmation", {
      requiresAcceptance: true,
    }),
    ...surpriseBookingPayments(),
  ],
  eventCentreBooking: [
    document("quote", "quote", { requiresAcceptance: true, validityDays: 7 }),
    document("bookingInvoice", "invoice", {
      advanceMode: "automatic",
      paymentTermsDays: 3,
    }),
    payment("bookingPayment"),
    receipt(),
    cautionRefund(),
  ],
  shortLetStay: [
    document("bookingInvoice", "invoice", { paymentTermsDays: 1 }),
    payment("bookingPayment"),
    receipt(),
    cautionRefund(),
  ],
  eventCatering: [
    document("quote", "quote", { requiresAcceptance: true, validityDays: 7 }),
    document("orderConfirmation", "orderConfirmation", {
      advanceMode: "automatic",
    }),
    depositInvoice("depositInvoice", 70, 3),
    payment("depositPayment"),
    receipt(),
    balanceInvoice("balanceInvoice", 1),
    payment("balancePayment"),
    receipt(),
  ],
  freelanceJob: [
    document("quote", "quote", { requiresAcceptance: true, validityDays: 14 }),
    document("invoice", "invoice", {
      advanceMode: "automatic",
      paymentTermsDays: 7,
    }),
    payment(),
    receipt(),
  ],
  madeToOrder: [
    document("quote", "quote", { requiresAcceptance: true, validityDays: 14 }),
    document("salesOrder", "salesOrder", {
      advanceMode: "automatic",
      requiresAcceptance: true,
    }),
    depositInvoice("depositInvoice", 60, 3),
    payment("depositPayment"),
    receipt(),
    balanceInvoice("balanceInvoice", 3),
    payment("balancePayment"),
    receipt(),
  ],
  photographyBooking: [
    document("quote", "quote", { requiresAcceptance: true, validityDays: 7 }),
    depositInvoice("bookingDepositInvoice", 30, 3),
    payment("bookingDeposit"),
    receipt(),
    balanceInvoice("balanceInvoice", 3),
    payment("balancePayment"),
    receipt(),
  ],
  retailOrder: [
    document("orderConfirmation", "orderConfirmation", {
      requiresAcceptance: true,
    }),
    payment(),
    receipt(),
  ],
  // For buyers whose accounts team only pays invoices that quote their PO.
  purchaseOrderSupply: [
    document("quote", "quote", {
      requestsPurchaseOrder: true,
      requiresAcceptance: true,
      validityDays: 14,
    }),
    document("orderConfirmation", "orderConfirmation", {
      advanceMode: "automatic",
    }),
    document("invoice", "invoice", { paymentTermsDays: 30 }),
    payment(),
    receipt(),
  ],
  wholesaleOnCredit: [
    document("quote", "quote", { requiresAcceptance: true, validityDays: 7 }),
    document("salesOrder", "salesOrder", { advanceMode: "automatic" }),
    document("invoice", "invoice", {
      advanceMode: "automatic",
      paymentTermsDays: 30,
    }),
    payment(),
    receipt(),
  ],
};

/** The steps of a brand-new workflow started without a sample. */
export const BLANK_WORKFLOW_STEPS: SampleStep[] = [
  step("quote", {
    documentType: "quote",
    kind: "document",
    requiresAcceptance: true,
    validityDays: 30,
  }),
];
