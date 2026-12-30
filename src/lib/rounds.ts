"use client";
/** One round with the client: take in the answers, run the same situations again, and record both. */
import { newId } from "./assemble";
import { requestReply, requestVerdicts, type LinkStatus } from "./client-api";
import { basicReading, checkReply, DISAGREE, directVerdicts, linkReading, mergeExtra, replyPoints, replyRequest, type Reading } from "./reply";
import { MAX_STEPS, type Brief, type Call, type CheckRequest, type Reply, type Step } from "./schema";
import { applyRun, judgedOver, type Told } from "./situations";

/** Adds the AI calls of this round, with what the code did not accept. */
const withSteps = (b: Brief, more: Step[]): Brief => (more.length ? { ...b, steps: [...b.steps, ...more].slice(-MAX_STEPS) } : b);
const testStep = (b: Brief, call: Call | undefined, judge: Told[]): Step[] => (call ? [{ ...call, job: "test", made: judge.length, stopped: judge.filter((v) => v.settled && b.checks.find((c) => c.id === v.id)?.status === "open").length }] : []);
const replyStep = (call: Call | undefined, r: Reading | null, reply: Reply): Step[] => (call && r ? [{ ...call, job: "reply", made: r.answers.length + r.changes.length + r.additions.length, stopped: reply.caught.length }] : []);

export interface Round { apply: (b: Brief) => Brief; reply: Reply; judged: boolean; read: boolean }

const asked = (b: Brief, replies: Pick<Reply, "sent" | "text">[]): CheckRequest => ({
  request: b.source, replies: replies.slice(-12).map((r) => ({ sent: r.sent.slice(0, 8_000), text: r.text })),
  checks: b.checks.map(({ id, scene, question }) => ({ id, scene, question })),
});

/** The judge looks at every situation again. What the client tapped is certain, so it wins over the judge. */
async function rerun(b: Brief, reply: Reply, direct: Told[], signal?: AbortSignal) {
  if (!b.checks.length) return { verdicts: direct, judged: false, judge: [] };
  let call: Call | undefined;
  try {
    const judge = await requestVerdicts(asked(b, [...b.replies, reply]), signal, (c) => { call = c; });
    return { verdicts: judgedOver(direct, judge), judged: true, judge, call };
  } catch (e) {
    if (signal?.aborted) throw e;
    return { verdicts: direct, judged: false, judge: [] };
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
  let call: Call | undefined;
  const [reading, tested] = await Promise.all([requestReply(replyRequest(b, text, points), signal, (c) => { call = c; }), rerun(b, draft, [], signal)]);
  const reply = checkReply(b, text, reading, points, "ai");
  const spare = tested.judged ? tested.verdicts : directVerdicts(reading, points);
  const apply = (x: Brief) => { const y = finish(reply, spare)(x); return y === x ? x : withSteps(y, [...replyStep(call, reading, reply), ...testStep(y, tested.call, tested.judge)]); };
  return { reply, apply, judged: tested.judged, read: true };
}

/** Answers from the client's own page. Tapped answers need no AI, so this works even when the AI is busy. */
export async function linkRound(b: Brief, answers: NonNullable<LinkStatus["answers"]>): Promise<Round> {
  const share = b.share!;
  const points = replyPoints(b);
  const { text, reading: tapped, extraFrom } = linkReading(b, share.items, answers.answers, answers.extra, points);
  let reading: Reading = tapped;
  let read = true;
  let call: Call | undefined, extra: Reading | null = null;
  const draft = { sent: share.sent, text } as Reply;
  const direct = directVerdicts(tapped, points);
  const [tested] = await Promise.all([
    rerun(b, draft, direct),
    answers.extra ? requestReply(replyRequest({ ...b, sent: share.sent }, text, points), undefined, (c) => { call = c; }).then((ai) => { extra = ai; reading = mergeExtra(tapped, ai, answers.extra, extraFrom); }).catch(() => { read = false; }) : null,
  ]);
  const checked = checkReply(b, text, reading, points, answers.extra && read ? "ai" : "basic", { sent: share.sent, share: share.id });
  const reply: Reply = answers.lang === "hi" ? { ...checked, hindi: true } : checked;
  const apply = (x: Brief) => { const y = finish(reply, tested.verdicts)(x); return y === x ? x : withSteps(y, [...replyStep(call, extra, reply), ...testStep(y, tested.call, tested.judge)]); };
  return { reply, apply, judged: tested.judged, read };
}

/** Runs all situations again on the words there are now, for example after adding one by hand. */
export async function testAgain(b: Brief): Promise<(b: Brief) => Brief> {
  let call: Call | undefined;
  const verdicts = await requestVerdicts(asked(b, b.replies), undefined, (c) => { call = c; });
  return (x) => { const y = applyRun(x, verdicts, "edit", newId("run")); return withSteps(y, testStep(y, call, verdicts)); };
}

