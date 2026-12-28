import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { AIError, type AIErrorCode } from "./ai/provider";
import { MAX_REQUEST_CHARS } from "./schema";

const STATUS: Record<AIErrorCode, number> = { not_configured: 503, rate_limited: 429, timeout: 504, unavailable: 503, invalid_output: 502, refused: 422 };
export const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

/** A simple per-address limit held in memory. It protects the AI budget on a small deployment, not against a real attack. */
const WINDOW_MS = 10 * 60_000;
const hits = new Map<string, number[]>();
export function allow(key: string, limit: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= limit) return false;
  recent.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(key, recent);
  return true;
}

/** Shared shell for both routes: limits, validation and safe error messages. The client's text is never logged. */
export async function handle<S extends z.ZodType>(req: Request, name: string, limit: number, schema: S, run: (input: z.infer<S>) => Promise<unknown>) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return fail("forbidden", "Requests are only accepted from this website.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_REQUEST_CHARS * 4 + 2000) return fail("too_long", "That request is too long.", 413);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("bad_request", "The request could not be read.", 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return fail("bad_request", parsed.error.issues[0]?.message ?? "Check the request and try again.", 400);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!allow(`${name}:${ip}`, limit)) return fail("too_many", "You have run several analyses in a short time. Please wait a few minutes.", 429);

  try {
    return NextResponse.json(await run(parsed.data));
  } catch (e) {
    const err = e instanceof AIError ? e : new AIError("unavailable", String(e));
    console.error(`[${name}] ${err.code} ${err.detail}`);
    return fail(err.code, err.message, STATUS[err.code]);
  }
}
