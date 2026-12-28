import { assembleBrief } from "../assemble";
import { BUILDERS, comparePlans, MIN_PLANS, planSchema, type Plan } from "../blindspots";
import type { DecisionId } from "../decisions";
import { ReadingSchema, replyReadingSchema, type BlindSpot, type Brief, type ReplyReading, type ReplyRequest } from "../schema";
import { builderPrompt, builderSystem, readerPrompt, READER_SYSTEM, replyPrompt, REPLY_SYSTEM } from "./prompts";
import { AIError, generateFirst, type AIProvider } from "./provider";

export async function analyze(ai: AIProvider[], request: string, signal: AbortSignal): Promise<Brief> {
  const { data: reading, model } = await generateFirst(ai, { tier: "reader", system: READER_SYSTEM, prompt: readerPrompt(request), schema: ReadingSchema, signal });
  return assembleBrief(request, reading, { engine: "ai", model });
}

/** Says which quote in a reply belongs to which point. src/lib/reply.ts checks each one before the user sees it. */
export async function readReply(ai: AIProvider[], input: ReplyRequest, signal: AbortSignal): Promise<ReplyReading> {
  const schema = replyReadingSchema(input.open.map((p) => p.ref), input.settled.map((p) => p.ref));
  return (await generateFirst(ai, { tier: "reader", system: REPLY_SYSTEM, prompt: replyPrompt(input), schema, signal })).data;
}

export async function findBlindSpots(ai: AIProvider[], request: string, open: DecisionId[], signal: AbortSignal): Promise<BlindSpot[]> {
  const schema = planSchema(open);
  const results = await Promise.allSettled(
    BUILDERS.map(async (b): Promise<Plan> => ({
      builder: b.id,
      choices: (await generateFirst(ai, { tier: "builder", system: builderSystem(b.persona), prompt: builderPrompt(request, open), schema, signal })).data as Record<string, string>,
    })),
  );
  const plans = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (plans.length < MIN_PLANS) {
    const failed = results.find((r) => r.status === "rejected");
    throw failed?.reason instanceof AIError ? failed.reason : new AIError("unavailable");
  }
  return comparePlans(open, plans);
}
