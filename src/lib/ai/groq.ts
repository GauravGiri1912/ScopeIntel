import { z } from "zod";
import { AIError, type AIProvider, type GenerateInput, type Tier } from "./provider";

interface GroqResponse {
  choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[];
}

/** The free plan allows 8,000 tokens a minute for each model, so the two tiers use different models and small answers. */
export class GroqProvider implements AIProvider {
  readonly name = "groq";
  constructor(private apiKey: string) {}
  model(tier: Tier) {
    return tier === "reader" ? process.env.GROQ_READER_MODEL || "openai/gpt-oss-120b" : process.env.GROQ_BUILDER_MODEL || "openai/gpt-oss-20b";
  }
  async generate<T>({ tier, system, prompt, schema, signal }: GenerateInput<T>) {
    const jsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
    delete jsonSchema.$schema;
    let res: Response;
    try {
      res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: this.model(tier),
          messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
          response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: jsonSchema } },
          reasoning_effort: "low",
          max_completion_tokens: tier === "reader" ? 4_500 : 800,
        }),
      });
    } catch (e) {
      throw new AIError(signal.aborted ? "timeout" : "unavailable", String(e));
    }
    if (res.status === 429 || res.status === 413) throw new AIError("rate_limited", `groq status ${res.status}`);
    if (res.status === 401 || res.status === 403) throw new AIError("not_configured", "The Groq key was rejected.");
    if (!res.ok) throw new AIError(res.status === 400 ? "invalid_output" : "unavailable", `groq status ${res.status}`);
    const choice = ((await res.json()) as GroqResponse).choices?.[0];
    if (choice?.message?.refusal) throw new AIError("refused");
    if (choice?.finish_reason !== "stop") throw new AIError("invalid_output", String(choice?.finish_reason));
    return choice.message?.content ?? "";
  }
}
