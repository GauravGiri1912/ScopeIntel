import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { limited, origin, signIn, TRIP, whoIs } from "@/lib/api";
import { safeNext } from "@/lib/next-path";
import { withGoogle } from "@/lib/server/accounts";
import { getDb } from "@/lib/server/db";
import { finishTrip, googleReady } from "@/lib/server/google";

const TripSchema = z.object({ state: z.string().min(20), nonce: z.string().min(20), verifier: z.string().min(43), next: z.string() });
const open = (raw?: string) => { try { return TripSchema.parse(JSON.parse(Buffer.from(raw ?? "", "base64url").toString("utf8"))); } catch { return null; } };

/** Google sends the browser back here. Every way out is a page that says what happened. */
export async function GET(req: Request) {
  const here = await origin(req), q = new URL(req.url).searchParams, jar = await cookies();
  const trip = open(jar.get(TRIP)?.value);
  jar.delete(TRIP);
  let at = "/login";
  const out = (problem: string) => NextResponse.redirect(`${here}${at}?problem=${problem}`);
  try {
    const db = await getDb();
    if (!db || !googleReady()) return out("google");
    const me = await whoIs(db);
    if (me) at = "/account";
    if (await limited(req, "google-back", 40)) return out("busy");
    // Without this check, somebody else's sign-in could be finished in this browser.
    if (!trip || q.get("state") !== trip.state) return out("expired");
    if (q.get("error")) return out("cancelled");
    const person = await finishTrip(trip, q.get("code") ?? "", `${here}/api/account/google/callback`);
    if (!person) return out("google");
    const done = await withGoogle(db, person, me);
    if ("problem" in done) return out(done.problem);
    if (!me) await signIn(db, done.account);
    return NextResponse.redirect(done.replaced ? `${here}/account?problem=replaced` : `${here}${safeNext(trip.next)}`);
  } catch (e) {
    console.error("[google]", e instanceof Error ? e.message : e);
    return out("google");
  }
}
