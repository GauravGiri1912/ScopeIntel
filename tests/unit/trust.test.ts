import { describe, expect, it } from "vitest";
import { basicBrief } from "@/lib/basic";
import { DECISION, type DecisionId } from "@/lib/decisions";
import { briefText, briefParts } from "@/lib/output";
import { readiness } from "@/lib/readiness";
import { AGREE, applyProposal, checkReply, directVerdicts, DISAGREE, linkReading, replyPoints } from "@/lib/reply";
import { acceptCheck, refuseCheck, toReview } from "@/lib/review";
import { finish } from "@/lib/rounds";
import { sampleProject } from "@/lib/sample";
import type { Brief, Check } from "@/lib/schema";
import { applyRun, decide } from "@/lib/situations";

/** A project where one decision is open, asked with our own question. */
const asking = (id: DecisionId): Brief => {
  const b = basicBrief("We sell cakes and want a website.");
  b.decisions = b.decisions.map((d) => (d.id === id ? { ...d, status: "missing", evidence: null, answer: "" } : d));
  b.questions = [{ id: `q-decision-${id}`, text: DECISION[id].question, why: "", weight: 90, priority: "high", related: { kind: "decision", id, label: "" }, origin: "client", answer: "", options: DECISION[id].choices ?? [], ask: "always" }];
  return b;
};
const typed = (id: DecisionId, text: string) => {
  const b = asking(id), points = replyPoints(b);
  const l = linkReading(b, [{ id: `q-decision-${id}`, kind: "question" }], [{ id: `q-decision-${id}`, text, unsure: false }], "", points);
  return checkReply(b, l.text, l.reading, points, "basic").proposals[0];
};

describe("an answer that puts the question off is not an answer", () => {
  const LATER = ["Let me ask my partner", "I will tell you later", "Depends", "It depends on the cost", "No idea", "pata nahi", "Baad mein batata hoon", "Hmm", "Need to check with my accountant", "skip", "Can we discuss this", "will confirm", "Call me", "What do you suggest"];
  for (const id of ["content", "revisions", "approver", "done", "hosting", "style", "budget", "deadline", "payment"] as const)
    it(`${id}: ${LATER.length} ways to put it off`, () => { expect(LATER.filter((x) => typed(id, x)?.firm)).toEqual([]); });
  it.each(["You decide", "As you like", "whatever is normal", "no preference"])("“%s” leaves it to the freelancer, and says so", (x) => {
    const p = typed("content", x);
    expect(p.firm).toBe(false);
    expect(p.note).toMatch(/leaves this to you/);
  });
  it("a bare yes does not answer a question that offers a choice", () => {
    expect(typed("content", "yes").firm).toBe(false);
    expect(typed("integrations", "No").firm).toBe(true);
  });
  it.each<[DecisionId, string]>([["approver", "I will decide"], ["approver", "My partner will check it and approve"], ["content", "We will write it and you check it"], ["hosting", "We will tell our IT company to do it"], ["revisions", "Two, then we pay for more"], ["upkeep", "I will update it every week"], ["done", "When we have checked every page"]])("%s: “%s” is still an answer", (id, x) => {
    expect(typed(id, x)).toMatchObject({ firm: true, note: "" });
  });
  it("does not take a look for a group of users", () => { expect(typed("users", "Warm colours and big photos, like a cosy cafe").firm).toBe(false); });
  it("does not settle a situation either, when no judge is there", () => {
    const b = basicBrief("Customers order cakes online."), c = b.checks[0], points = replyPoints(b);
    const l = linkReading(b, [{ id: `q-check-${c.id}`, kind: "question" }], [{ id: `q-check-${c.id}`, text: "Let me ask my partner", unsure: false }], "", points);
    const r = checkReply(b, l.text, l.reading, points, "basic");
    expect(applyRun({ ...b, replies: [r] }, directVerdicts(l.reading, points), r.id, "x").checks[0].status).toBe("open");
  });
});

describe("a client who says no to a guess", () => {
  it("is heard without a reason, and the guess leaves the brief", () => {
    const b = asking("revisions");
    b.assumptions = [{ decision: "revisions", text: "Two rounds of changes are included.", include: true }];
    const points = replyPoints(b), items = [{ id: "revisions", kind: "assumption" as const }];
    const l = linkReading(b, items, [{ id: "revisions", text: DISAGREE, unsure: false }], "", points);
    const r = checkReply(b, l.text, l.reading, points, "basic", { sent: "", share: "s" });
    expect(r.proposals[0]).toMatchObject({ firm: false, agrees: false });
    const after = finish(r, [])(b);
    expect(after.assumptions[0].include).toBe(false);
    expect(briefText(after).split("## Original request")[0]).not.toContain("this brief assumes");
    const yes = linkReading(b, items, [{ id: "revisions", text: AGREE, unsure: false }], "", points);
    expect(finish(checkReply(b, yes.text, yes.reading, points, "basic", { sent: "", share: "t" }), [])(b).assumptions[0].include).toBe(true);
  });
});

describe("nothing from a reply enters the brief before it is accepted", () => {
  it("an unread change blocks the price, and the brief says so", async () => {
    let b = await sampleProject(true);
    const change = b.replies[0].proposals.find((p) => p.kind === "change")!;
    for (const p of b.replies[0].proposals) if (p !== change) b = applyProposal(b, p).brief;
    for (const c of toReview(b).checks) b = acceptCheck(b, c.id);
    expect(readiness(b)).toMatchObject({ level: "blocked" });
    expect(readiness(b).blockers.some((x) => x.text.includes("20 March"))).toBe(true);
    expect(briefText(b)).toContain("Not reviewed yet");
    b = applyProposal(b, change).brief;
    expect(readiness(b).level).toBe("assumed");
    expect(briefText(b)).not.toContain("Not reviewed yet");
  });
  it("an answered situation waits too", async () => {
    let b = await sampleProject(true);
    const wait = toReview(b).checks;
    expect(wait.length).toBeGreaterThan(0);
    expect(briefParts(b).behaves.map((c) => c.id)).not.toContain(wait[0].id);
    b = acceptCheck(b, wait[0].id);
    expect(briefParts(b).behaves.map((c) => c.id)).toContain(wait[0].id);
    expect(b.history.at(-1)).toMatchObject({ kind: "answer", evidence: wait[0].evidence! });
  });
  it("a refused answer is asked again, and the same words cannot settle it later", async () => {
    const b = await sampleProject(true), c = toReview(b).checks[0], quote = c.evidence!.quote;
    const after = refuseCheck(b, c.id), open = after.checks.find((x) => x.id === c.id)!;
    expect(open).toMatchObject({ status: "open", answer: "" });
    expect(after.questions.some((q) => q.related.id === c.id)).toBe(true);
    expect(decide(after, open, { id: c.id, settled: true, answer: "x", quote, doubt: "" }).status).toBe("open");
  });
  it("another wording of the same proof is not a different answer", async () => {
    const b = await sampleProject(), c = b.checks.find((x) => x.status === "settled")! as Check;
    expect(decide(b, c, { id: c.id, settled: true, answer: "Said in other words", quote: c.evidence!.quote, doubt: "" })).toEqual(c);
  });
  it("points left over from an earlier reply are still shown", async () => {
    const b = await sampleProject(true);
    const later: Brief = { ...b, replies: [...b.replies, { ...b.replies[0], id: "r2", proposals: [] }] };
    expect(toReview(later).cards).toHaveLength(b.replies[0].proposals.length);
  });
});
