import type { SectionStyles, Template } from "../types";

/**
 * Page, text, accent and a soft tint. With a letterhead the slots take its
 * colours by role, like the other built-in templates.
 */
const ELEGANT_PALETTE = ["#ffffff", "#1c1917", "#8a6a4f", "#f6f1ea"];

/** Light and open, made to sit under the Centred letterhead. */
function elegantStyles(index: number, last: number): SectionStyles {
  if (index === 0) {
    return {
      backgroundColor: "$colorPalette[0]",
      color: "$colorPalette[1]",
      padding: "1.75rem 3rem 1.5rem",
    };
  }
  // Rules and the closing panel sit in from the page edge, lined up with
  // the Centred letterhead's rule.
  if (index === last) {
    return {
      backgroundColor: "$colorPalette[3]",
      borderRadius: "6px",
      color: "$colorPalette[1]",
      margin: "0.5rem 2rem 2rem",
      padding: "1.5rem",
    };
  }
  return {
    backgroundColor: "$colorPalette[0]",
    borderTop: "1px solid $colorPalette[2]",
    color: "$colorPalette[1]",
    margin: "0 2rem",
    padding: "1.5rem 1rem",
  };
}

/**
 * The third built-in design for a document type, drawn with the sample
 * content of `base`. Its ID ends in "-elegant", which gives it the Centred
 * letterhead by default.
 */
export function elegantStarter(
  base: Template,
  { id, name }: { id: string; name: string },
): Template {
  const last = base.sections.length - 1;
  return {
    ...base,
    colorPalette: [...ELEGANT_PALETTE],
    globalStyles: {
      backgroundColor: "$colorPalette[0]",
      color: "$colorPalette[1]",
      ...(base.globalStyles.currency
        ? { currency: base.globalStyles.currency }
        : {}),
      fontFamily: 'Georgia, "Times New Roman", serif',
      fontSize: "14px",
    },
    id,
    name,
    sections: base.sections.map((section, index) => ({
      ...section,
      styles: elegantStyles(index, last),
    })),
  };
}

/**
 * A type's built-in templates in the order people see them: Professional
 * first (the default when an organization hasn't made one of its own, as
 * when the assistant drafts a document), then the rest, then an Elegant one
 * made from Professional ("invoice-professional" → "invoice-elegant").
 */
export function starterLineup(starters: Template[]): Template[] {
  const professional = starters.find((starter) =>
    starter.id.endsWith("-professional"),
  );
  if (!professional) return starters;
  return [
    professional,
    ...starters.filter((starter) => starter !== professional),
    elegantStarter(professional, {
      id: professional.id.replace(/-professional$/, "-elegant"),
      name: professional.name.replace(/^Professional/, "Elegant"),
    }),
  ];
}
