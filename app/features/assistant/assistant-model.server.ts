import Anthropic from "@anthropic-ai/sdk";

/**
 * The only place that talks to the Claude API, so tests can replace it.
 */

/**
 * The models the assistant can run on, with list prices in US dollars per
 * million tokens (cache writes are the 5-minute kind, 1.25× input).
 * `serverFallback`: whether the API can retry a policy decline on another
 * model itself; Claude Haiku 5.5 has no such fallback.
 */
const MODELS = {
  "claude-haiku-5-5": {
    cacheRead: 0.01,
    cacheWrite: 0.125,
    input: 0.1,
    output: 0.5,
    serverFallback: false,
  },
  "claude-sonnet-5-5": {
    cacheRead: 0.1,
    cacheWrite: 2.5,
    input: 2,
    output: 10,
    serverFallback: true,
  },
  "claude-opus-5-5": {
    cacheRead: 0.2,
    cacheWrite: 5,
    input: 4,
    output: 20,
    serverFallback: true,
  },
} as const;

export type AssistantModel = keyof typeof MODELS;
export const ASSISTANT_MODELS = Object.keys(MODELS) as AssistantModel[];

/** Cheap enough to offer free; set ASSISTANT_MODEL to change it. */
export const DEFAULT_ASSISTANT_MODEL: AssistantModel = "claude-haiku-5-5";

function isAssistantModel(model: string | undefined): model is AssistantModel {
  return Boolean(model && model in MODELS);
}

/** The model this server runs the assistant on. */
export function assistantModel(): AssistantModel {
  const configured = process.env.ASSISTANT_MODEL;
  return isAssistantModel(configured) ? configured : DEFAULT_ASSISTANT_MODEL;
}

export type AssistantMessageParam = Anthropic.Beta.BetaMessageParam;
export type AssistantContentBlock = Anthropic.Beta.BetaContentBlockParam;
export type AssistantReply = Anthropic.Beta.BetaMessage;
export type AssistantToolDefinition = Anthropic.Beta.BetaTool;
export type AssistantSystemBlock = Anthropic.Beta.BetaTextBlockParam;

/** In mocks mode a scripted stand-in answers, so no key is needed. */
function usesMocks() {
  return process.env.MOCKS === "true";
}

export function isAssistantConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY) || usesMocks();
}

let client: Anthropic | null = null;

function getClient() {
  client ??= new Anthropic({
    apiKey:
      process.env.ANTHROPIC_API_KEY || (usesMocks() ? "mock-key" : undefined),
  });
  return client;
}

/**
 * Streams one reply, passing text to `onText` as it arrives, and resolves
 * with the complete message.
 */
export async function streamAssistantReply(
  {
    system,
    messages,
    tools,
  }: {
    system: AssistantSystemBlock[];
    messages: AssistantMessageParam[];
    tools: AssistantToolDefinition[];
  },
  { signal, onText }: { signal?: AbortSignal; onText: (text: string) => void },
): Promise<AssistantReply> {
  const model = assistantModel();
  const stream = getClient().beta.messages.stream(
    {
      // Caches the whole conversation so far; each tool round reuses it.
      cache_control: { type: "ephemeral" },
      max_tokens: 64_000,
      messages,
      model,
      output_config: { effort: "medium" },
      system,
      tools,
      // On a policy decline, the API retries on a fallback model itself.
      ...(MODELS[model].serverFallback
        ? {
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default" as const,
          }
        : {}),
    },
    { signal },
  );
  stream.on("text", onText);
  return await stream.finalMessage();
}

export function isAbortError(error: unknown) {
  return error instanceof Anthropic.APIUserAbortError;
}

export function isApiError(error: unknown) {
  return error instanceof Anthropic.APIError;
}

/**
 * Estimated cost of one call at list price, in millionths of a dollar. Uses
 * the model that answered (a fallback can differ from the one asked for).
 */
export function estimateCostMicros(
  usage: AssistantReply["usage"],
  model: string,
) {
  const prices = MODELS[isAssistantModel(model) ? model : assistantModel()];
  return Math.round(
    usage.input_tokens * prices.input +
      usage.output_tokens * prices.output +
      (usage.cache_read_input_tokens ?? 0) * prices.cacheRead +
      (usage.cache_creation_input_tokens ?? 0) * prices.cacheWrite,
  );
}
