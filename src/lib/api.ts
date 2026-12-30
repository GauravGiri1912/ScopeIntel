import "server-only";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { AIError, type AIErrorCode } from "./ai/provider";
import { MAX_REQUEST_CHARS } from "./schema";
import { claim, endSession, ownerKey, SESSION_DAYS, sessionAccount, startSession, type Account } from "./server/accounts";
import { getDb, type Db } from "./server/db";
import { hash, secret, underLimit } from "./server/projects";

const STATUS: Record<AIErrorCode, number> = { not_configured: 503, rate_limited: 429, timeout: 504, unavailable: 503, invalid_output: 502, refused: 422 };
export const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

/** Used when there is no database. It protects the AI budget on a small deployment, not against a real attack. */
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
export async function limited(req: Request, name: string, limit: number) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  // The address is hashed, so no visitor address is stored.
  const key = `${name}:${hash(ip).slice(0, 24)}`;
  const db = await getDb().catch(() => null);
  const ok = db ? await underLimit(db, key, limit).catch(() => allow(key, limit)) : allow(key, limit);
  return ok ? null : fail("too_many", "That is a lot of requests in a short time. Please wait a few minutes.", 429);
}

/** This website as the visitor sees it. */
export async function origin(req: Request) {
  const h = await headers(), host = h.get("host") ?? new URL(req.url).host;
  return `${(await secured()) ? "https" : "http"}://${host}`;
}
const secured = async () => (await headers()).get("x-forwarded-proto")?.split(",")[0] === "https" || !!process.env.VERCEL;

const sameSite = (req: Request) => {
  const origin = req.headers.get("origin");
  try { return !origin || new URL(origin).host === req.headers.get("host"); } catch { return false; }
};
type Parsed<T> = { data: T; error?: undefined } | { data?: undefined; error: NextResponse };
/** The checks every route shares: same website, size, shape and how often. */
export async function receive<S extends z.ZodType>(req: Request, name: string, limit: number, schema: S, maxBytes = MAX_REQUEST_CHARS * 12): Promise<Parsed<z.infer<S>>> {
  if (!sameSite(req)) return { error: fail("forbidden", "Requests are only accepted from this website.", 403) };
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) return { error: fail("too_long", "That is too long.", 413) };
  let body: unknown;
  try {
    const raw = await req.text();
    if (raw.length > maxBytes) return { error: fail("too_long", "That is too long.", 413) };
    body = JSON.parse(raw);
  } catch {
    return { error: fail("bad_request", "The request could not be read.", 400) };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { error: fail("bad_request", parsed.error.issues[0]?.message ?? "Check the request and try again.", 400) };
  const over = await limited(req, name, limit);
  return over ? { error: over } : { data: parsed.data };
}

const asAIError = (name: string, e: unknown) => {
  const err = e instanceof AIError ? e : new AIError("unavailable", String(e));
  // The client's text is never logged.
  console.error(`[${name}] ${err.code} ${err.detail}`);
  return err;
};
/** For AI routes that answer once. */
export async function handle<S extends z.ZodType>(req: Request, name: string, limit: number, schema: S, run: (input: z.infer<S>) => Promise<unknown>) {
  const { data, error } = await receive(req, name, limit, schema);
  if (error) return error;
  try {
    return NextResponse.json(await run(data as z.infer<S>));
  } catch (e) {
    const err = asAIError(name, e);
    return fail(err.code, err.message, STATUS[err.code]);
  }
}
/** For the long analysis: one JSON object on each line, sent as soon as a step has finished. */
export function streamLines(name: string, run: (send: (line: object) => void) => Promise<void>) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(c) {
      const send = (line: object) => { try { c.enqueue(encoder.encode(`${JSON.stringify(line)}\n`)); } catch { /* the visitor left */ } };
      try { await run(send); } catch (e) { const err = asAIError(name, e); send({ type: "error", code: err.code, message: err.message }); }
      try { c.close(); } catch { /* already closed */ }
    },
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

/* ---------- Who owns a project: the signed-in person, or else this browser. Both are random secrets in cookies that scripts cannot read. ---------- */

const GUEST = "scopeintel_owner", SESSION = "scopeintel_session";
export const TRIP = "scopeintel_google";
const cookie = async (name: string) => { const v = (await cookies()).get(name)?.value; return v && /^[\w-]{20,64}$/.test(v) ? v : null; };
export async function setCookie(name: string, value: string, days: number) {
  (await cookies()).set(name, value, { httpOnly: true, sameSite: "lax", secure: await secured(), path: "/", maxAge: Math.round(60 * 60 * 24 * days) });
}
export async function whoIs(db: Db): Promise<Account | null> {
  const token = await cookie(SESSION);
  return token ? sessionAccount(db, token) : null;
}
export async function ownerOf(db: Db, create: boolean): Promise<string | null> {
  const account = await whoIs(db);
  if (account) return ownerKey(account.id);
  let value = await cookie(GUEST);
  if (!value) {
    if (!create) return null;
    value = secret();
    await setCookie(GUEST, value, 365);
  }
  return hash(value);
}
/** Starts a session and brings along the work made in this browser. */
export async function signIn(db: Db, account: Account) {
  const old = await cookie(SESSION);
  if (old) await endSession(db, old);
  await setCookie(SESSION, await startSession(db, account.id), SESSION_DAYS);
  const guest = await cookie(GUEST);
  return { account, ...(guest ? await claim(db, hash(guest), account.id) : { moved: 0, left: 0 }) };
}
export async function signOut(db: Db) {
  const token = await cookie(SESSION);
  if (token) await endSession(db, token);
  (await cookies()).delete(SESSION);
}
/** Guessing one person's password is slowed down wherever the tries come from. */
export const mayTry = (db: Db, email: string) => underLimit(db, `account:${hash(email).slice(0, 24)}`, 10);
export const TOO_MANY = () => fail("too_many", "Too many tries for this account. Please wait ten minutes.", 429);
/** Runs a database step, and answers calmly when there is no database. */
export async function withDb(run: (db: Db) => Promise<NextResponse>): Promise<NextResponse> {
  try {
    const db = await getDb();
    if (!db) return fail("no_database", "This copy of ScopeIntel has no database, so projects stay in your browser.", 501);
    return await run(db);
  } catch (e) {
    console.error("[db]", e instanceof Error ? e.message : e);
    return fail("database", "Saving is not available right now. Your work is still in this browser.", 503);
  }
}
