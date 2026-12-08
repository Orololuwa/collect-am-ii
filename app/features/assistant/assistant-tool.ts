import { z } from "zod";

/**
 * Who a tool runs for. It always comes from the signed-in session, never from
 * the model's input, so a tool can't reach another organization.
 */
export type AssistantToolContext = {
  organizationId: string;
  userId: string;
  /** The chat the tool runs in, so drafts can report back to it. */
  conversationId?: string | null;
};

/**
 * What a tool may do without asking:
 * - `read` looks things up.
 * - `write` changes the organization's own records (customers, products), and
 *   the reply lists what it changed.
 * - `draft` prepares something that only happens once the member confirms it.
 */
export type AssistantToolEffect = "read" | "write" | "draft";

/** A problem the model can act on, e.g. by asking the member a question. */
export class AssistantToolError extends Error {
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AssistantToolError";
    this.code = code;
    this.details = details;
  }
}

export type AssistantToolFailure = {
  code: string;
  message: string;
  details?: Record<string, unknown>;
};

export type AssistantToolResult =
  | { ok: true; data: unknown }
  | { ok: false; error: AssistantToolFailure };

/** A tool as the registry and the agent loop see it. */
export type AssistantTool = {
  name: string;
  description: string;
  effect: AssistantToolEffect;
  input: z.ZodType;
  /**
   * Validates the input and runs the tool. Expected problems come back as
   * `ok: false`; anything else throws.
   */
  execute: (
    rawInput: unknown,
    context: AssistantToolContext,
  ) => Promise<AssistantToolResult>;
};

export function defineAssistantTool<Input extends z.ZodType>(tool: {
  name: string;
  description: string;
  effect: AssistantToolEffect;
  input: Input;
  run: (
    input: z.output<Input>,
    context: AssistantToolContext,
  ) => Promise<unknown>;
}): AssistantTool {
  return {
    description: tool.description,
    effect: tool.effect,
    execute: async (rawInput, context) => {
      const parsed = tool.input.safeParse(rawInput);
      if (!parsed.success) {
        return {
          error: {
            code: "invalidInput",
            details: {
              issues: parsed.error.issues.map((issue) => ({
                message: issue.message,
                path: issue.path.join("."),
              })),
            },
            message: "The input doesn't match this tool's schema.",
          },
          ok: false,
        };
      }
      try {
        return { data: await tool.run(parsed.data, context), ok: true };
      } catch (error) {
        if (error instanceof AssistantToolError) {
          return {
            error: {
              code: error.code,
              details: error.details,
              message: error.message,
            },
            ok: false,
          };
        }
        throw error;
      }
    },
    input: tool.input,
    name: tool.name,
  };
}

/** The tool's input as JSON Schema, the shape the Claude API expects. */
export function toolInputJsonSchema(tool: AssistantTool) {
  return z.toJSONSchema(tool.input, { io: "input" });
}
