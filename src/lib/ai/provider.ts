import type { z } from "zod";

export type Tier = "reader" | "builder";
export interface GenerateInput<T> {
  tier: Tier;
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  signal: AbortSignal;
}
export interface AIProvider {
  readonly name: string;
  /** How long to wait for this provider when another one is waiting behind it. */
  readonly patience?: Record<Tier, number>;
  model(tier: Tier): string;
  /** Returns JSON text or a parsed object. It is validated by the caller, never by the provider. */
  generate<T>(input: GenerateInput<T>): Promise<unknown>;
}

export type AIErrorCode = "not_configured" | "rate_limited" | "timeout" | "unavailable" | "invalid_output" | "refused";
const MESSAGES: Record<AIErrorCode, string> = {
  not_configured: "AI analysis is not set up on this server yet.",
  rate_limited: "The AI service is busy. Wait a minute and try again.",
  timeout: "The AI took too long to answer. Try again, or shorten the request.",
  unavailable: "The AI service cannot be reached right now.",
  invalid_output: "The AI returned an answer we could not verify, so we did not show it. Please try again.",
  refused: "The AI declined to analyse this text. Check it for sensitive content and try again.",
};
export class AIError extends Error {
  constructor(readonly code: AIErrorCode, readonly detail = "") {
    super(MESSAGES[code]);
    this.name = "AIError";
  }
}

/** Calls the provider, validates the answer, and retries once if the shape is wrong. */
export async function generateValid<T>(ai: AIProvider, input: GenerateInput<T>): Promise<T> {
  let prompt = input.prompt;
  let detail = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      let raw = await ai.generate({ ...input, prompt });
      if (typeof raw === "string") raw = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
      const result = input.schema.safeParse(raw);
      if (result.success) return result.data;
      detail = result.error.issues.slice(0, 4).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    } catch (e) {
      if (input.signal.aborted) throw new AIError("timeout");
      if (e instanceof AIError && e.code !== "invalid_output") throw e;
      if (!(e instanceof AIError) && !(e instanceof SyntaxError)) throw new AIError("unavailable", String(e));
      detail = "The answer was not complete, valid JSON.";
    }
    prompt = `${input.prompt}\n\nYour previous answer did not match the required JSON format (${detail}). Return the complete JSON again.`;
  }
  throw new AIError("invalid_output", detail);
}

const PATIENCE: Record<Tier, number> = { reader: 60_000, builder: 25_000 };

/** Tries each provider in order and says which model answered. A refusal is final, so text is never shopped around. */
export async function generateFirst<T>(list: AIProvider[], input: GenerateInput<T>): Promise<{ data: T; model: string }> {
  let last = new AIError("not_configured");
  for (const [i, ai] of list.entries()) {
    const more = i < list.length - 1;
    const signal = more ? AbortSignal.any([input.signal, AbortSignal.timeout((ai.patience ?? PATIENCE)[input.tier])]) : input.signal;
    try {
      return { data: await generateValid(ai, { ...input, signal }), model: ai.model(input.tier) };
    } catch (e) {
      last = e instanceof AIError ? e : new AIError("unavailable", String(e));
      if (last.code === "refused" || input.signal.aborted) throw last;
      if (more) console.warn(`[ai] ${ai.name} failed (${last.code}), trying ${list[i + 1].name}`);
    }
  }
  throw last;
}
