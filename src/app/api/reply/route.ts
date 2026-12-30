import { getProviders } from "@/lib/ai";
import { readReply } from "@/lib/ai/pipeline";
import { handle } from "@/lib/api";
import { ReplyRequestSchema, type Call } from "@/lib/schema";

export const maxDuration = 120;

export const POST = (req: Request) =>
  handle(req, "reply", 15, ReplyRequestSchema, async (input) => {
    let call: Call | undefined;
    const reading = await readReply(getProviders(), input, AbortSignal.timeout(110_000), (c) => { call = c; });
    return { reading, call };
  });
