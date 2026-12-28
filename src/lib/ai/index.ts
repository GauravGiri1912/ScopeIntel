import "server-only";
import { AnthropicProvider } from "./anthropic";
import { ClaudeCliProvider } from "./claude-cli";
import { GeminiProvider } from "./gemini";
import { GroqProvider } from "./groq";
import { AIError, type AIProvider } from "./provider";

/**
 * Lists the providers to try, in order, from server environment variables. Keys never reach the browser.
 * Claude or Gemini comes first. Groq is the backup, or the only provider when it has the only key.
 */
export function getProviders(): AIProvider[] {
  const choice = process.env.AI_PROVIDER?.trim().toLowerCase();
  const anthropic = process.env.ANTHROPIC_API_KEY?.trim();
  const gemini = process.env.GEMINI_API_KEY?.trim();
  if (choice === "claude-cli" && !process.env.VERCEL) return [new ClaudeCliProvider()];
  const groq = process.env.GROQ_API_KEY?.trim();
  const list: AIProvider[] = [];
  if (choice !== "groq") {
    if (anthropic && choice !== "gemini") list.push(new AnthropicProvider(anthropic));
    else if (gemini && choice !== "anthropic") list.push(new GeminiProvider(gemini), new GeminiProvider(gemini, true));
  }
  if (groq) list.push(new GroqProvider(groq));
  if (!list.length) throw new AIError("not_configured", "Set GEMINI_API_KEY, GROQ_API_KEY or ANTHROPIC_API_KEY.");
  return list;
}
