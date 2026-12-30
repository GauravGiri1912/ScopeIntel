import "server-only";
/**
 * "Continue with Google": the authorization code flow with PKCE. Google tells us that the address exists and
 * belongs to the person, which a typed address never proves. Only the name and the address are asked for.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { secret } from "./projects";

/** Another address is possible only on a computer that runs the tests, never on a deployed copy. */
const test = () => (process.env.VERCEL ? "" : process.env.GOOGLE_TEST_URL?.trim() ?? "");
const AUTH = () => (test() ? `${test()}/auth` : "https://accounts.google.com/o/oauth2/v2/auth");
const TOKEN = () => (test() ? `${test()}/token` : "https://oauth2.googleapis.com/token");
const keys = () => ({ id: process.env.GOOGLE_CLIENT_ID?.trim() ?? "", secret: process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "" });
/** Without both keys the button is not shown. */
export const googleReady = () => !!keys().id && !!keys().secret;

export interface Trip { state: string; nonce: string; verifier: string; next: string }
export interface GooglePerson { sub: string; email: string; name: string }

export function startTrip(next: string, back: string): { trip: Trip; url: string } {
  const trip = { state: secret(), nonce: secret(), verifier: secret() + secret(), next };
  const q = new URLSearchParams({
    client_id: keys().id, redirect_uri: back, response_type: "code", scope: "openid email profile", state: trip.state, nonce: trip.nonce,
    code_challenge: createHash("sha256").update(trip.verifier).digest("base64url"), code_challenge_method: "S256", prompt: "select_account",
  });
  return { trip, url: `${AUTH()}?${q}` };
}

const Claims = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]), aud: z.string(), exp: z.number(), nonce: z.string(),
  sub: z.string().min(1).max(255), email: z.string().trim().toLowerCase().max(200).pipe(z.email()), email_verified: z.literal(true), name: z.string().trim().optional(),
});
/** The token comes straight from Google over TLS, so its signature needs no second check. Who it is for, its age and our nonce do. */
export function readToken(token: string, nonce: string, now = Date.now()): GooglePerson | null {
  try {
    const c = Claims.parse(JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")));
    if (c.aud !== keys().id || c.nonce !== nonce || c.exp * 1000 < now) return null;
    return { sub: c.sub, email: c.email, name: (c.name || c.email.split("@")[0]).slice(0, 80) };
  } catch {
    return null;
  }
}
export async function finishTrip(trip: Trip, code: string, back: string): Promise<GooglePerson | null> {
  const res = await fetch(TOKEN(), {
    method: "POST", signal: AbortSignal.timeout(10_000), cache: "no-store",
    body: new URLSearchParams({ code, client_id: keys().id, client_secret: keys().secret, redirect_uri: back, grant_type: "authorization_code", code_verifier: trip.verifier }),
  });
  const body = z.object({ id_token: z.string() }).safeParse(await res.json().catch(() => null));
  if (!res.ok || !body.success) { console.error("[google] token refused", res.status); return null; }
  return readToken(body.data.id_token, trip.nonce);
}
