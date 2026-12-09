import { AssistantToolError } from "./assistant-tool";
import type { DealDocumentType } from "~/features/deals/deal-documents";
import {
  BUILDER_TEMPLATE_TYPES,
  DOCUMENT_TYPE_NAMES,
} from "~/features/deals/deal-documents";
import {
  createTemplateFromStarterInDatabase,
  getStarterTemplates,
} from "~/features/templates/shared/templates-library.server";
import { prisma } from "~/utils/database.server";

/** Marks a built-in design in a list of template choices. */
export const DESIGN_CHOICE_PREFIX = "design:";

export type TemplateChoice = {
  /** A template's id, or `design:<designId>` for a built-in design. */
  id: string;
  name: string;
  isDefault: boolean;
  kind: "template" | "design";
};

/**
 * Every template a document of this type can use, in the order the draft
 * card's picker shows them: the business's own templates (default first),
 * then the built-in designs. "The second template" means the second here.
 */
export async function templateChoices(
  organizationId: string,
  type: DealDocumentType,
): Promise<TemplateChoice[]> {
  const templates = await prisma.template.findMany({
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    select: { id: true, isDefault: true, name: true },
    where: { organizationId, type },
  });
  // A design the business already added shows once, as their template.
  const names = new Set(templates.map((template) => template.name));
  return [
    ...templates.map((template) => ({
      ...template,
      kind: "template" as const,
    })),
    ...getStarterTemplates(BUILDER_TEMPLATE_TYPES[type])
      .filter((design) => !names.has(design.name))
      .map((design) => ({
        id: `${DESIGN_CHOICE_PREFIX}${design.id}`,
        isDefault: false,
        kind: "design" as const,
        name: design.name,
      })),
  ];
}

/**
 * A template id to draft with. A built-in design becomes one of the
 * business's templates the first time it's picked (named after the design,
 * not made the default); picking it again reuses that one.
 */
export async function resolveTemplateChoice({
  organizationId,
  type,
  templateId,
}: {
  organizationId: string;
  type: DealDocumentType;
  templateId: string;
}) {
  if (!templateId.startsWith(DESIGN_CHOICE_PREFIX)) {
    return templateId;
  }
  const designId = templateId.slice(DESIGN_CHOICE_PREFIX.length);
  const builderType = BUILDER_TEMPLATE_TYPES[type];
  const design = getStarterTemplates(builderType).find(
    (entry) => entry.id === designId,
  );
  if (!design) {
    throw new AssistantToolError(
      "designNotFound",
      `There's no ${DOCUMENT_TYPE_NAMES[type].toLowerCase()} design with that id. Call list_templates with the type.`,
    );
  }
  const existing = await prisma.template.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { id: true },
    where: { name: design.name, organizationId, type },
  });
  if (existing) {
    return existing.id;
  }
  // Picking a design for one draft doesn't change the default for others.
  const created = await createTemplateFromStarterInDatabase({
    makeDefault: false,
    name: design.name,
    organizationId,
    starterId: design.id,
    type: builderType,
  });
  return created.id;
}
