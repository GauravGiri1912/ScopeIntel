/** What a reply brought in and the user has not looked at yet. None of it is in the brief until it is accepted. */
import { newId } from "./assemble";
import { checkQuestion } from "./questions";
import type { Brief, Check, Proposal } from "./schema";

/** Points of every reply, so a card left over from an earlier reply is never lost. */
export function toReview(b: Pick<Brief, "replies" | "checks">): { cards: Proposal[]; checks: Check[]; total: number } {
  const cards = b.replies.flatMap((r) => r.proposals.filter((p) => p.state === "open"));
  const checks = b.checks.filter((c) => c.status === "settled" && c.seen === false);
  return { cards, checks, total: cards.length + checks.length };
}
export const isSeen = (c: Check) => c.status === "settled" && c.seen !== false;

export function acceptCheck(b: Brief, id: string): Brief {
  const c = b.checks.find((x) => x.id === id);
  if (!c?.evidence || c.seen !== false) return b;
  return {
    ...b, checks: b.checks.map((x) => (x.id === id ? { ...x, seen: true, before: undefined } : x)),
    history: [...b.history, { id: newId("log"), at: new Date().toISOString(), reply: c.evidence.msg ?? "", kind: c.before ? "change" as const : "answer" as const, label: `${c.scene} ${c.question}`, before: c.before ?? "", after: c.answer, evidence: c.evidence, effects: [] }],
  };
}
/** The words do not answer it after all. They are remembered, so the next test cannot settle it with them again. */
export function refuseCheck(b: Brief, id: string, note = "You did not take this as the answer: "): Brief {
  const c = b.checks.find((x) => x.id === id);
  if (!c) return b;
  const quote = c.evidence?.quote ?? "";
  const open: Check = { ...c, status: "open", answer: "", evidence: null, by: "client", seen: undefined, before: undefined, note: quote ? `${note}“${quote}”` : "You opened this again.", refused: quote ? [...(c.refused ?? []), quote] : c.refused };
  return { ...b, checks: b.checks.map((x) => (x.id === id ? open : x)), questions: b.questions.some((q) => q.related.id === id) ? b.questions : [...b.questions, checkQuestion(open, 0)] };
}
