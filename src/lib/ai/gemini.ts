import { z } from "zod";
import { AIError, type AIProvider, type GenerateInput, type Tier } from "./provider";

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  constructor(private apiKey: string) {}
  model(tier: Tier) {
    return tier === "reader" ? process.env.AI_READER_MODEL || "gemini-3.8-flash" : process.env.AI_BUILDER_MODEL || "gemini-3.8-flash";
  }
  async generate<T>({ tier, system, prompt, schema, signal }: GenerateInput<T>) {
    const responseJsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
    delete responseJsonSchema.$schema;
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${this.model(tier)}:generateContent`, {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", responseJsonSchema, maxOutputTokens: tier === "reader" ? 24_000 : 6_000 },
        }),
      });
    } catch (e) {
      throw new AIError(signal.aborted ? "timeout" : "unavailable", String(e));
    }
    if (res.status === 429) throw new AIError("rate_limited");
    if (res.status === 401 || res.status === 403) throw new AIError("not_configured", "The API key was rejected.");
    if (!res.ok) throw new AIError("unavailable", `status ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as GeminiResponse;
    const candidate = data.candidates?.[0];
    if (data.promptFeedback?.blockReason || candidate?.finishReason === "SAFETY" || candidate?.finishReason === "PROHIBITED_CONTENT") throw new AIError("refused");
    if (candidate?.finishReason !== "STOP") throw new AIError("invalid_output", String(candidate?.finishReason));
    return (candidate.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  }
}
