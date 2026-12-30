import { NextResponse } from "next/server";
import { fail, receive, withDb } from "@/lib/api";
import { AnswersSchema, answerShare, openClientPage } from "@/lib/server/projects";

/** The client's answers. Needs only the link, and can be used once. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data, error } = await receive(req, "client", 30, AnswersSchema);
  if (error) return error;
  return withDb(async (db) => {
    const view = await openClientPage(db, token);
    if (view.state === "gone") return fail("gone", "This link is no longer open. Ask the sender for a new one.", 410);
    if (view.state === "answered") return fail("answered", "These questions were already answered.", 409);
    // A yes counts only on a page that asked for one, and such a page takes nothing else.
    if (!!view.page.agree !== !!data.agree) return fail("bad_request", "Check your answer and try again.", 400);
    const known = new Set([...view.page.questions, ...view.page.assumptions].map((x) => x.id));
    const answers = { ...data, answers: data.answers.filter((a) => known.has(a.id)) };
    return (await answerShare(db, token, answers)) ? NextResponse.json({ received: true }) : fail("answered", "These questions were already answered.", 409);
  });
}
