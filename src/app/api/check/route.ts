import { getProviders } from "@/lib/ai";
import { judge } from "@/lib/ai/pipeline";
import { handle } from "@/lib/api";
import { CheckRequestSchema } from "@/lib/schema";

export const maxDuration = 120;

/** Runs the given situations against everything the client has written. The browser decides nothing without a quote. */
export const POST = (req: Request) =>
  handle(req, "check", 40, CheckRequestSchema, async (input) => ({ verdicts: await judge(getProviders(), input, AbortSignal.timeout(110_000)) }));
