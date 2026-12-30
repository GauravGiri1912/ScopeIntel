import { getProviders } from "@/lib/ai";
import { toHindi } from "@/lib/ai/pipeline";
import { handle } from "@/lib/api";
import { TranslateRequestSchema, type Call } from "@/lib/schema";

export const maxDuration = 60;

export const POST = (req: Request) =>
  handle(req, "translate", 15, TranslateRequestSchema, async ({ lines }) => {
    let call: Call | undefined;
    const hindi = await toHindi(getProviders(), lines, AbortSignal.timeout(50_000), (c) => { call = c; });
    return { lines: hindi, call };
  });
