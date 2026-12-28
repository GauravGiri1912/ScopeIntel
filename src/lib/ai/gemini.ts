import { z } from "zod";
import { AIError, type AIProvider, type GenerateInput, type Tier } from "./provider";

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

/**
 * The free plan allows 15 calls a minute for each model, so the reader and the five builders use
 * different ones. As a backup, each tier uses the other one. On 28 December 2026 the larger Flash
 * models were too slow on the free plan (18 seconds or more for one word).
 */
const MODELS: Record<Tier, string> = { reader: "gemini-3.5-flash-lite", builder: "gemini-3.1-flash-lite" };
export class GeminiProvider implements AIProvider {
  readonly name: string;
  /** These models normally answer in 1 to 10 seconds. */
  readonly patience = { reader: 35_000, builder: 9_000 };
  constructor(private apiKey: string, private backup = false) {
    this.name = backup ? "gemini-backup" : "gemini";
  }
  model(tier: Tier) {
    if (this.backup) return MODELS[tier === "reader" ? "builder" : "reader"];
    return (tier === "reader" ? process.env.AI_READER_MODEL : process.env.AI_BUILDER_MODEL) || MODELS[tier];
  }
  async generate<T>({ tier, system, prompt, schema, signal }: GenerateInput<T>) {
    const responseJsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
    delete responseJsonSchema.$schema;
    const send = () =>
      fetch(`https://generativelanguage.googleapis.com/v1beta/models/${this.model(tier)}:generateContent`, {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", responseJsonSchema, maxOutputTokens: tier === "reader" ? 24_000 : 6_000, thinkingConfig: { thinkingLevel: tier === "reader" ? "high" : "low" } },
        }),
      });
    let res: Response;
    try {
      res = await send();
      if (res.status === 503) {
        // Short spikes in demand are common on the free plan.
        await new Promise((r) => setTimeout(r, 1_500));
        res = await send();
      }
    } catch (e) {
      throw new AIError(signal.aborted ? "timeout" : "unavailable", String(e));
    }
    if (res.status === 429) throw new AIError("rate_limited");
    if (res.status === 401 || res.status === 403) throw new AIError("not_configured", "The API key was rejected.");
    if (!res.ok) throw new AIError("unavailable", `gemini status ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as GeminiResponse;
    const candidate = data.candidates?.[0];
    if (data.promptFeedback?.blockReason || candidate?.finishReason === "SAFETY" || candidate?.finishReason === "PROHIBITED_CONTENT") throw new AIError("refused");
    if (candidate?.finishReason !== "STOP") throw new AIError("invalid_output", String(candidate?.finishReason));
    return (candidate.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  }
}
