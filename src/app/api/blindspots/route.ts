import { getProviders } from "@/lib/ai";
import { findBlindSpots } from "@/lib/ai/pipeline";
import { handle } from "@/lib/api";
import { BlindSpotRequestSchema } from "@/lib/schema";

export const maxDuration = 120;

export const POST = (req: Request) =>
  handle(req, "blindspots", 20, BlindSpotRequestSchema, async ({ request, open }) => ({
    blindSpots: await findBlindSpots(getProviders(), request, [...new Set(open)], AbortSignal.timeout(110_000)),
  }));
