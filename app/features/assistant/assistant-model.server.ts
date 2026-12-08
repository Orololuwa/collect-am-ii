import Anthropic from "@anthropic-ai/sdk";

/**
 * The only place that talks to the Claude API, so tests can replace it.
 */

export const ASSISTANT_MODEL = "claude-opus-5-5";

/** List prices for Claude Opus 5.5, in US dollars per million tokens. */
const PRICE_PER_MILLION = {
  cacheRead: 0.2,
  cacheWrite: 5,
  input: 4,
  output: 20,
};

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
  const stream = getClient().beta.messages.stream(
    {
      betas: ["server-side-fallback-2026-07-01"],
      // Caches the whole conversation so far; each tool round reuses it.
      cache_control: { type: "ephemeral" },
      // On a policy decline, the API retries on a fallback model itself.
      fallbacks: "default",
      max_tokens: 64_000,
      messages,
      model: ASSISTANT_MODEL,
      output_config: { effort: "medium" },
      system,
      tools,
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

/** Estimated cost of one call at list price, in millionths of a dollar. */
export function estimateCostMicros(usage: AssistantReply["usage"]) {
  return Math.round(
    usage.input_tokens * PRICE_PER_MILLION.input +
      usage.output_tokens * PRICE_PER_MILLION.output +
      (usage.cache_read_input_tokens ?? 0) * PRICE_PER_MILLION.cacheRead +
      (usage.cache_creation_input_tokens ?? 0) * PRICE_PER_MILLION.cacheWrite,
  );
}
