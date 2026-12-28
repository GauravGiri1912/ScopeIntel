import { getProviders } from "@/lib/ai";
import { analyze } from "@/lib/ai/pipeline";
import { handle } from "@/lib/api";
import { AnalyzeRequestSchema } from "@/lib/schema";

export const maxDuration = 180;

export const POST = (req: Request) =>
  handle(req, "analyze", 15, AnalyzeRequestSchema, async ({ request }) => ({
    brief: await analyze(getProviders(), request, AbortSignal.timeout(170_000)),
  }));
