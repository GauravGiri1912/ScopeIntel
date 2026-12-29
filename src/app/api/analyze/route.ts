import { getProviders } from "@/lib/ai";
import { analyze } from "@/lib/ai/pipeline";
import { receive, streamLines } from "@/lib/api";
import { AnalyzeRequestSchema } from "@/lib/schema";

export const maxDuration = 180;

export async function POST(req: Request) {
  const { data, error } = await receive(req, "analyze", 15, AnalyzeRequestSchema);
  if (error) return error;
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(170_000)]);
  return streamLines("analyze", async (send) => send({ type: "done", brief: await analyze(getProviders(), data.request, signal, send) }));
}
