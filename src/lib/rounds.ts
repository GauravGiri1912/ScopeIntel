"use client";
/** One round with the client: take in the answers, run the same situations again, and record both. */
import { newId } from "./assemble";
import { requestReply, requestVerdicts, type LinkStatus } from "./client-api";
import { basicReading, checkReply, DISAGREE, directVerdicts, linkReading, mergeExtra, replyPoints, replyRequest, type Reading } from "./reply";
import type { Brief, CheckRequest, Reply } from "./schema";
import { applyRun, judgedOver, type Told } from "./situations";

export interface Round { apply: (b: Brief) => Brief; reply: Reply; judged: boolean; read: boolean }

const asked = (b: Brief, replies: Pick<Reply, "sent" | "text">[]): CheckRequest => ({
  request: b.source, replies: replies.slice(-12).map((r) => ({ sent: r.sent.slice(0, 8_000), text: r.text })),
  checks: b.checks.map(({ id, scene, question }) => ({ id, scene, question })),
});

/** The judge looks at every situation again. What the client tapped is certain, so it wins over the judge. */
async function rerun(b: Brief, reply: Reply, direct: Told[], signal?: AbortSignal) {
  if (!b.checks.length) return { verdicts: direct, judged: false };
  try {
    const judge = await requestVerdicts(asked(b, [...b.replies, reply]), signal);
    return { verdicts: judgedOver(direct, judge), judged: true };
  } catch (e) {
    if (signal?.aborted) throw e;
    return { verdicts: direct, judged: false };
  }
}
/** A guess the client said no to is not said again. This only takes something out of the brief, so it needs no review. */
const withoutRefused = (b: Brief, reply: Reply) => {
  const no = new Set(reply.proposals.filter((p) => p.evidence.quote === DISAGREE).flatMap((p) => p.targets.map((t) => t.id)));
  return b.assumptions.map((a) => (no.has(a.decision) ? { ...a, include: false } : a));
};
export const finish = (reply: Reply, verdicts: Told[]) => (b: Brief): Brief =>
  b.replies.some((r) => r.id === reply.id || (reply.share && r.share === reply.share)) ? b
    : applyRun({ ...b, assumptions: withoutRefused(b, reply), replies: [...b.replies, reply], share: b.share?.id === reply.share ? null : b.share }, verdicts, reply.id, newId("run"));

/** A reply pasted from email or chat. Throws when the AI cannot read it, unless `basic` is set. */
export async function pastedRound(b: Brief, text: string, basic: boolean, signal: AbortSignal): Promise<Round> {
  const points = replyPoints(b);
  if (basic) {
    const reading = basicReading(b, text, points);
    const reply = checkReply(b, text, reading, points, "basic");
    return { reply, apply: finish(reply, directVerdicts(reading, points)), judged: false, read: false };
  }
  // The judge only needs the text, so both calls run side by side.
  const draft = { sent: b.sent, text } as Reply;
  const [reading, tested] = await Promise.all([requestReply(replyRequest(b, text, points), signal), rerun(b, draft, [], signal)]);
  const reply = checkReply(b, text, reading, points, "ai");
  const spare = tested.judged ? tested.verdicts : directVerdicts(reading, points);
  return { reply, apply: finish(reply, spare), judged: tested.judged, read: true };
}

/** Answers from the client's own page. Tapped answers need no AI, so this works even when the AI is busy. */
export async function linkRound(b: Brief, answers: NonNullable<LinkStatus["answers"]>): Promise<Round> {
  const share = b.share!;
  const points = replyPoints(b);
  const { text, reading: tapped, extraFrom } = linkReading(b, share.items, answers.answers, answers.extra, points);
  let reading: Reading = tapped;
  let read = true;
  const draft = { sent: share.sent, text } as Reply;
  const direct = directVerdicts(tapped, points);
  const [tested] = await Promise.all([
    rerun(b, draft, direct),
    answers.extra ? requestReply(replyRequest({ ...b, sent: share.sent }, text, points)).then((ai) => { reading = mergeExtra(tapped, ai, answers.extra, extraFrom); }).catch(() => { read = false; }) : null,
  ]);
  const reply = checkReply(b, text, reading, points, answers.extra && read ? "ai" : "basic", { sent: share.sent, share: share.id });
  return { reply, apply: finish(reply, tested.verdicts), judged: tested.judged, read };
}

/** Runs all situations again on the words there are now, for example after adding one by hand. */
export async function testAgain(b: Brief): Promise<(b: Brief) => Brief> {
  const verdicts = await requestVerdicts(asked(b, b.replies));
  return (x) => applyRun(x, verdicts, "edit", newId("run"));
}

