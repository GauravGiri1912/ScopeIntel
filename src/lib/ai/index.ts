import "server-only";
import { AnthropicProvider } from "./anthropic";
import { ClaudeCliProvider } from "./claude-cli";
import { GeminiProvider } from "./gemini";
import { AIError, type AIProvider } from "./provider";

/** Picks the provider from server environment variables. Keys never reach the browser. */
export function getProvider(): AIProvider {
  const choice = process.env.AI_PROVIDER?.trim().toLowerCase();
  const anthropic = process.env.ANTHROPIC_API_KEY?.trim();
  const gemini = process.env.GEMINI_API_KEY?.trim();
  if (choice === "claude-cli" && !process.env.VERCEL) return new ClaudeCliProvider();
  if (anthropic && choice !== "gemini") return new AnthropicProvider(anthropic);
  if (gemini && choice !== "anthropic") return new GeminiProvider(gemini);
  throw new AIError("not_configured", "Set ANTHROPIC_API_KEY or GEMINI_API_KEY.");
}
