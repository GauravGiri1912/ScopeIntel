import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { AIError, type AIProvider, type GenerateInput, type Tier } from "./provider";

export class AnthropicProvider implements AIProvider {
  readonly name = "anthropic";
  private client: Anthropic;
  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey, maxRetries: 1 });
  }
  model(tier: Tier) {
    return tier === "reader" ? process.env.AI_READER_MODEL || "claude-opus-5-6" : process.env.AI_BUILDER_MODEL || "claude-sonnet-5-6";
  }
  async generate<T>({ tier, system, prompt, schema, signal }: GenerateInput<T>) {
    try {
      const stream = this.client.beta.messages.stream(
        {
          model: this.model(tier),
          max_tokens: tier === "reader" ? 20_000 : 4_000,
          // If a safety filter declines by mistake, the API retries on another model in the same call.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system,
          messages: [{ role: "user", content: prompt }],
          output_config: { effort: tier === "reader" ? "medium" : "low", format: zodOutputFormat(schema) },
        },
        { signal },
      );
      const message = await stream.finalMessage();
      if (message.stop_reason === "refusal") throw new AIError("refused");
      if (message.stop_reason !== "end_turn") throw new AIError("invalid_output", String(message.stop_reason));
      return message.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    } catch (e) {
      if (e instanceof AIError) throw e;
      if (e instanceof Anthropic.APIUserAbortError || e instanceof Anthropic.APIConnectionTimeoutError) throw new AIError("timeout");
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new AIError("not_configured", "The API key was rejected.");
      if (e instanceof Anthropic.RateLimitError) throw new AIError("rate_limited");
      if (e instanceof Anthropic.APIError) throw new AIError("unavailable", `status ${e.status}: ${e.message}`);
      if (e instanceof Anthropic.AnthropicError || e instanceof SyntaxError) throw new AIError("invalid_output", String(e));
      throw e;
    }
  }
}
