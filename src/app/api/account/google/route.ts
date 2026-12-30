import { NextResponse } from "next/server";
import { limited, origin, setCookie, TRIP } from "@/lib/api";
import { safeNext } from "@/lib/next-path";
import { googleReady, startTrip } from "@/lib/server/google";

/** Sends the browser to Google. What must match on the way back waits in a cookie for ten minutes. */
export async function GET(req: Request) {
  const here = await origin(req), next = safeNext(new URL(req.url).searchParams.get("next"));
  if (!googleReady()) return NextResponse.redirect(`${here}/login?problem=google`);
  if (await limited(req, "google", 40)) return NextResponse.redirect(`${here}/login?problem=busy`);
  const { trip, url } = startTrip(next, `${here}/api/account/google/callback`);
  await setCookie(TRIP, Buffer.from(JSON.stringify(trip)).toString("base64url"), 10 / 1440);
  return NextResponse.redirect(url);
}
