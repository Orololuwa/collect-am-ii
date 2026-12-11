import { addConversationNote } from "./assistant-conversations.server";
import { letterheadCardFor } from "./assistant-letterhead.server";
import { updateNote } from "./assistant-prompt.server";
import type { AssistantToolContext } from "./assistant-tool";
import { AssistantToolError } from "./assistant-tool";
import type { SetupCard } from "./assistant-types";
import {
  createPendingAction,
  retrievePendingAction,
} from "./pending-actions.server";
import type { DealDocumentType } from "~/features/deals/deal-documents";
import { BUILDER_TEMPLATE_TYPES } from "~/features/deals/deal-documents";
import { DOCUMENT_TYPE_NAMES } from "~/features/deals/deal-emails.server";
import type { PaymentSettings } from "~/features/deals/payment-options";
import { PAYMENT_OPTIONS } from "~/features/deals/payment-options";
import englishWorkflows from "~/features/localization/locales/en/workflows";
import {
  createTemplateFromStarterInDatabase,
  getStarterTemplates,
  setDefaultTemplateInDatabase,
} from "~/features/templates/shared/templates-library.server";
import type { WorkflowSampleKey } from "~/features/workflows/workflow-samples";
import {
  WORKFLOW_SAMPLE_KEYS,
  WORKFLOW_SAMPLES,
} from "~/features/workflows/workflow-samples";
import {
  SAMPLE_TEXT_KEYS,
  STEP_NAME_KEYS,
} from "~/features/workflows/workflows-constants";
import { saveWorkflowWithStepsToDatabase } from "~/features/workflows/workflows-model.server";
import type {
  AssistantPendingAction,
  PaymentOption,
  Prisma,
} from "~/generated/client";
import { prisma } from "~/utils/database.server";

/**
 * Templates and workflows: creating a template from a built-in design (runs
 * straight away), and making a template the default or creating a workflow
 * from a sample (both wait for the member, since they change what every
 * future deal does).
 */

/** Translates a key in the `workflows` namespace. */
export type WorkflowTranslate = (key: string) => string;

/** The English text, for the model and when no translator is given. */
export function englishWorkflowText(key: string): string {
  let value: unknown = englishWorkflows;
  for (const part of key.split(".")) {
    value = (value as Record<string, unknown> | undefined)?.[part];
  }
  return typeof value === "string" ? value : key;
}

function label(type: string) {
  return DOCUMENT_TYPE_NAMES[type as DealDocumentType] ?? type;
}

function isSampleKey(key: string): key is WorkflowSampleKey {
  return (WORKFLOW_SAMPLE_KEYS as readonly string[]).includes(key);
}

function sampleStepTypes(sampleKey: WorkflowSampleKey) {
  return WORKFLOW_SAMPLES[sampleKey].map((step) =>
    step.kind === "document" ? (step.documentType ?? "document") : step.kind,
  );
}

/** The built-in designs a new template of a type can start from. */
export function listTemplateDesigns(type: DealDocumentType) {
  return getStarterTemplates(BUILDER_TEMPLATE_TYPES[type]).map((design) => ({
    designId: design.id,
    name: design.name,
  }));
}

/**
 * Creates a template from a built-in design. The first template of a type
 * becomes its default, as there's nothing to replace.
 */
export async function createTemplateFromDesign({
  organizationId,
  type,
  designId,
  name,
}: {
  organizationId: string;
  type: DealDocumentType;
  designId?: string;
  name?: string;
}) {
  const designs = getStarterTemplates(BUILDER_TEMPLATE_TYPES[type]);
  const design = designId
    ? designs.find((entry) => entry.id === designId)
    : designs[0];
  if (!design) {
    throw new AssistantToolError(
      "designNotFound",
      `There's no ${label(type).toLowerCase()} design with that id. Call list_template_designs.`,
    );
  }
  const hasTemplates = await prisma.template.count({
    where: { organizationId, type },
  });
  const created = await createTemplateFromStarterInDatabase({
    makeDefault: hasTemplates === 0,
    name: name ?? design.name,
    organizationId,
    starterId: design.id,
    type: BUILDER_TEMPLATE_TYPES[type],
  });
  return {
    created: true,
    template: {
      id: created.id,
      isDefault: hasTemplates === 0,
      name: created.name,
      type,
      typeLabel: label(type),
    },
  };
}

/** The built-in workflow samples, with their steps in order. */
export function listWorkflowSamples() {
  return WORKFLOW_SAMPLE_KEYS.map((key) => {
    const steps = sampleStepTypes(key);
    return {
      description: englishWorkflowText(SAMPLE_TEXT_KEYS[key].description),
      name: englishWorkflowText(SAMPLE_TEXT_KEYS[key].name),
      sampleKey: key,
      startsWith: steps[0] ?? null,
      steps,
    };
  });
}

type SetDefaultPayload = { templateId: string };
type CreateWorkflowPayload = {
  sampleKey: WorkflowSampleKey;
  name: string | null;
  /** For the first invoice step; null for no due date, undefined to keep. */
  paymentTermsDays?: number | null;
  /** Left out, every option and no bank account. */
  payment?: Partial<PaymentSettings>;
};

const confirmNote =
  "Nothing has changed yet. The member confirms it with the button on the card.";

/** Prepares making a template the default for its type. */
export async function draftSetDefaultTemplate(
  { templateId }: { templateId: string },
  { organizationId, userId, conversationId }: AssistantToolContext,
) {
  const template = await prisma.template.findFirst({
    select: { id: true, isDefault: true, name: true, type: true },
    where: { id: templateId, organizationId },
  });
  if (!template || !(template.type in BUILDER_TEMPLATE_TYPES)) {
    throw new AssistantToolError(
      "templateNotFound",
      "There's no document template with that id. Call list_templates.",
    );
  }
  if (template.isDefault) {
    throw new AssistantToolError(
      "alreadyDefault",
      `"${template.name}" is already the default ${label(template.type).toLowerCase()} template.`,
    );
  }
  const current = await prisma.template.findFirst({
    select: { name: true },
    where: { isDefault: true, organizationId, type: template.type },
  });
  const payload: SetDefaultPayload = { templateId: template.id };
  const action = await createPendingAction({
    conversationId,
    kind: "setDefaultTemplate",
    organizationId,
    payload: payload as unknown as Prisma.InputJsonValue,
    userId,
  });
  return {
    actionId: action.id,
    note: confirmNote,
    replaces: current?.name ?? null,
    status: "awaitingConfirmation" as const,
    template: template.name,
    type: label(template.type),
  };
}

/** Prepares creating a workflow from a built-in sample. */
export async function draftCreateWorkflow(
  {
    sampleKey,
    name,
    paymentTermsDays,
    paymentOptions,
    bankName,
    bankAccountNumber,
    bankAccountName,
  }: {
    sampleKey: string;
    name?: string;
    paymentTermsDays?: number | null;
    paymentOptions?: PaymentOption[];
    bankName?: string;
    bankAccountNumber?: string;
    bankAccountName?: string;
  },
  { organizationId, userId, conversationId }: AssistantToolContext,
) {
  if (!isSampleKey(sampleKey)) {
    throw new AssistantToolError(
      "sampleNotFound",
      "There's no sample with that key. Call list_workflow_samples.",
    );
  }
  const steps = WORKFLOW_SAMPLES[sampleKey];
  if (
    paymentTermsDays !== undefined &&
    !steps.some((step) => step.documentType === "invoice")
  ) {
    throw new AssistantToolError(
      "noInvoiceStep",
      "That sample has no invoice step, so payment terms don't apply.",
    );
  }
  const payload: CreateWorkflowPayload = {
    name: name ?? null,
    payment: {
      ...(paymentOptions
        ? {
            paymentOptions: PAYMENT_OPTIONS.filter((option) =>
              paymentOptions.includes(option),
            ),
          }
        : {}),
      ...(bankName && bankAccountNumber && bankAccountName
        ? { bankAccountName, bankAccountNumber, bankName }
        : {}),
    },
    paymentTermsDays,
    sampleKey,
  };
  const action = await createPendingAction({
    conversationId,
    kind: "createWorkflow",
    organizationId,
    payload: payload as unknown as Prisma.InputJsonValue,
    userId,
  });
  return {
    actionId: action.id,
    name: name ?? englishWorkflowText(SAMPLE_TEXT_KEYS[sampleKey].name),
    note: confirmNote,
    status: "awaitingConfirmation" as const,
    steps: sampleStepTypes(sampleKey),
  };
}

export type SetDefaultTemplateResult = {
  kind: "setDefaultTemplate";
  templateId: string;
  name: string;
};

export type CreateWorkflowResult = {
  kind: "createWorkflow";
  workflowId: string;
  name: string;
};

export async function executeSetDefaultTemplate(
  action: AssistantPendingAction,
  { organizationId }: AssistantToolContext,
) {
  const { templateId } = action.payload as unknown as SetDefaultPayload;
  const updated = await setDefaultTemplateInDatabase({
    organizationId,
    templateId,
  });
  if (!updated) {
    // Thrown so the claim is released; the route reports it.
    throw new AssistantToolError("templateNotFound", "The template is gone.");
  }
  const result: SetDefaultTemplateResult = {
    kind: "setDefaultTemplate",
    name: updated.name,
    templateId: updated.id,
  };
  return {
    afterConfirm: async () => {
      await addConversationNote(
        action.conversationId,
        updateNote(
          `The member confirmed request ${action.id}: "${updated.name}" is now the default ${label(updated.type).toLowerCase()} template.`,
        ),
      );
    },
    result,
  };
}

export async function executeCreateWorkflow(
  action: AssistantPendingAction,
  { organizationId }: AssistantToolContext,
  translate: WorkflowTranslate = englishWorkflowText,
) {
  const { sampleKey, name, paymentTermsDays, payment } =
    action.payload as unknown as CreateWorkflowPayload;
  let termsApplied = false;
  const steps = WORKFLOW_SAMPLES[sampleKey].map(({ stepName, ...settings }) => {
    const applyTerms =
      paymentTermsDays !== undefined &&
      !termsApplied &&
      settings.documentType === "invoice";
    if (applyTerms) termsApplied = true;
    return {
      ...settings,
      name: translate(STEP_NAME_KEYS[stepName]),
      paymentTermsDays: applyTerms
        ? (paymentTermsDays ?? null)
        : settings.paymentTermsDays,
      templateId: null,
    };
  });
  const workflow = await saveWorkflowWithStepsToDatabase({
    description: translate(SAMPLE_TEXT_KEYS[sampleKey].description),
    name: name ?? translate(SAMPLE_TEXT_KEYS[sampleKey].name),
    organizationId,
    payment,
    sampleKey,
    steps,
  });
  const result: CreateWorkflowResult = {
    kind: "createWorkflow",
    name: workflow.name,
    workflowId: workflow.id,
  };
  return {
    afterConfirm: async () => {
      await addConversationNote(
        action.conversationId,
        updateNote(
          `The member confirmed request ${action.id}: the workflow "${workflow.name}" (id ${workflow.id}) was created. Use it for the request it was made for.`,
        ),
      );
    },
    result,
  };
}

/** The card for a template, workflow or letterhead change waiting for the member. */
export async function buildSetupCard({
  actionId,
  organizationId,
  userId,
}: AssistantToolContext & { actionId: string }): Promise<SetupCard | null> {
  const action = await retrievePendingAction({
    id: actionId,
    organizationId,
    userId,
  });
  if (
    !action ||
    (action.kind !== "setDefaultTemplate" &&
      action.kind !== "createWorkflow" &&
      action.kind !== "updateLetterhead")
  ) {
    return null;
  }
  const status: SetupCard["status"] =
    action.status === "confirmed"
      ? "done"
      : action.status === "cancelled"
        ? "cancelled"
        : action.expiresAt <= new Date()
          ? "expired"
          : "pending";
  const base = {
    actionId: action.id,
    payloadHash: action.payloadHash,
    status,
  };

  if (action.kind === "updateLetterhead") {
    return {
      ...base,
      kind: "updateLetterhead",
      letterhead: await letterheadCardFor(action, organizationId),
      template: null,
      workflow: null,
    };
  }

  if (action.kind === "setDefaultTemplate") {
    const { templateId } = action.payload as unknown as SetDefaultPayload;
    const template = await prisma.template.findFirst({
      select: { id: true, name: true, type: true },
      where: { id: templateId, organizationId },
    });
    if (!template)
      return {
        ...base,
        kind: "setDefaultTemplate",
        status: "unavailable",
        template: null,
        workflow: null,
        letterhead: null,
      };
    const current = await prisma.template.findFirst({
      select: { name: true },
      where: {
        id: { not: template.id },
        isDefault: true,
        organizationId,
        type: template.type,
      },
    });
    return {
      ...base,
      kind: "setDefaultTemplate",
      template: {
        id: template.id,
        name: template.name,
        replaces: status === "done" ? null : (current?.name ?? null),
        typeLabel: label(template.type),
      },
      workflow: null,
      letterhead: null,
    };
  }

  const payload = action.payload as unknown as CreateWorkflowPayload;
  const result = action.result as CreateWorkflowResult | null;
  return {
    ...base,
    kind: "createWorkflow",
    template: null,
    workflow: {
      createdId: result?.workflowId ?? null,
      name: result?.name ?? payload.name,
      paymentOptions: payload.payment?.paymentOptions ?? [...PAYMENT_OPTIONS],
      bankAccount:
        payload.payment?.bankName && payload.payment.bankAccountNumber
          ? `${payload.payment.bankName} · ${payload.payment.bankAccountNumber}`
          : null,
      paymentTermsDays:
        payload.paymentTermsDays === undefined
          ? (WORKFLOW_SAMPLES[payload.sampleKey].find(
              (step) => step.documentType === "invoice",
            )?.paymentTermsDays ?? null)
          : payload.paymentTermsDays,
      sampleKey: payload.sampleKey,
      steps: sampleStepTypes(payload.sampleKey),
    },
    letterhead: null,
  };
}
