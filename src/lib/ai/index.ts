import "server-only";
import { GeminiProvider } from "./gemini";
import { GroqProvider } from "./groq";
import { AIError, type AIProvider } from "./provider";

/**
 * Lists the providers to try, in order, from server environment variables. Keys never reach the browser.
 * Gemini comes first, then its second model. Groq is the backup, or the only provider when it has the only key.
 */
export function getProviders(): AIProvider[] {
  const choice = process.env.AI_PROVIDER?.trim().toLowerCase();
  const gemini = process.env.GEMINI_API_KEY?.trim();
  const groq = process.env.GROQ_API_KEY?.trim();
  const list: AIProvider[] = [];
  if (gemini && choice !== "groq") list.push(new GeminiProvider(gemini), new GeminiProvider(gemini, true));
  if (groq) list.push(new GroqProvider(groq));
  if (!list.length) throw new AIError("not_configured", "Set GEMINI_API_KEY or GROQ_API_KEY.");
  return list;
}
