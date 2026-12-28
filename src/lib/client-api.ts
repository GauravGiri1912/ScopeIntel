import { z } from "zod";
import type { DecisionId } from "./decisions";
import { BlindSpotSchema, BriefSchema, replyReadingSchema, type ReplyRequest } from "./schema";

export class ApiError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}
async function post<T>(url: string, body: unknown, schema: z.ZodType<T>, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError("offline", "We could not reach the server. Check your connection and try again.");
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = z.object({ error: z.object({ code: z.string(), message: z.string() }) }).safeParse(data);
    throw err.success ? new ApiError(err.data.error.code, err.data.error.message) : new ApiError("server", "Something went wrong on our side. Please try again.");
  }
  const ok = schema.safeParse(data);
  if (!ok.success) throw new ApiError("server", "The server sent an answer we could not read. Please try again.");
  return ok.data;
}
export const requestBrief = (request: string, signal: AbortSignal) => post("/api/analyze", { request }, z.object({ brief: BriefSchema }), signal).then((r) => r.brief);
export const requestBlindSpots = (request: string, open: DecisionId[]) => post("/api/blindspots", { request, open }, z.object({ blindSpots: z.array(BlindSpotSchema) })).then((r) => r.blindSpots);
export const requestReply = (input: ReplyRequest, signal: AbortSignal) =>
  post("/api/reply", input, z.object({ reading: replyReadingSchema(input.open.map((p) => p.ref), input.settled.map((p) => p.ref)) }), signal).then((r) => r.reading);

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and blocked permissions.
    const area = Object.assign(document.createElement("textarea"), { value: text });
    area.style.cssText = "position:fixed;opacity:0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
