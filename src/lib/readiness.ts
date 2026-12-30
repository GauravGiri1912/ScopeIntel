/** Is it safe to price and start? Decided by rules anyone can check. No score, and no AI. */
import { openAssumptions } from "./assumptions";
import { DECISION, isBlocking } from "./decisions";
import { openQuestions } from "./questions";
import { toReview } from "./review";
import type { Brief } from "./schema";

export interface Reason { id: string; text: string; view: "requirements" | "checks" | "client" }
export interface Readiness { level: "blocked" | "assumed" | "ready"; title: string; detail: string; blockers: Reason[]; risks: Reason[] }

/** The points the brief and the offer list as open. One number, used everywhere. */
export const openPoints = (b: Brief) => openAssumptions(b).length + openQuestions(b).length;

export function readiness(b: Brief): Readiness {
  const assumed = new Set(openAssumptions(b).map((a) => a.decision));
  const open = b.decisions.filter((d) => d.status === "missing" || d.status === "unclear");
  const waiting = toReview(b);
  const unread = waiting.cards.filter((p) => p.kind === "change"), other = waiting.total - unread.length;
  const blockers: Reason[] = [
    ...unread.map((p) => ({ id: "round", text: `Not reviewed yet: the client wrote “${p.evidence.quote.replace(/\s+/g, " ").slice(0, 160)}”`, view: "client" as const })),
    ...b.contradictions.filter((c) => !c.resolution.trim()).map((c) => ({ id: c.id, text: c.summary, view: "requirements" as const })),
    ...open.filter((d) => isBlocking(d.id) && !assumed.has(d.id)).map((d) => ({ id: `dec-${d.id}`, text: `${DECISION[d.id].label}: ${d.status === "unclear" ? "mentioned, but not settled" : "not mentioned"}`, view: "checks" as const })),
  ];
  const risks: Reason[] = [
    ...(other ? [{ id: "round", text: `${other} ${other === 1 ? "point" : "points"} from your client ${other === 1 ? "is" : "are"} not reviewed yet`, view: "client" as const }] : []),
    ...b.checks.filter((c) => c.status === "open").map((c) => ({ id: c.id, text: `${c.scene} ${c.question}`, view: "checks" as const })),
    ...open.filter((d) => assumed.has(d.id)).map((d) => ({ id: `dec-${d.id}`, text: `Assumed: ${b.assumptions.find((a) => a.decision === d.id)!.text}`, view: "checks" as const })),
    ...open.filter((d) => !isBlocking(d.id) && !assumed.has(d.id)).map((d) => ({ id: `dec-${d.id}`, text: `${DECISION[d.id].label} is open`, view: "checks" as const })),
    ...b.ambiguities.filter((a) => !a.answer.trim()).map((a) => ({ id: a.id, text: `“${a.phrase}” can mean different things`, view: "requirements" as const })),
    ...b.deliverables.filter((d) => d.flag).map((d) => ({ id: d.id, text: `Recheck “${d.text}”`, view: "requirements" as const })),
  ];
  const n = blockers.length;
  if (n) return { level: "blocked", title: "Not safe to price yet", detail: unread.length === n ? "Your client changed something, and you have not reviewed it yet." : `${n} ${n === 1 ? "point decides" : "points decide"} the price or the date, and ${n === 1 ? "it is" : "they are"} still open.`, blockers, risks };
  const left = openPoints(b);
  if (risks.length) return { level: "assumed", title: "You can price it, with conditions", detail: left ? `Nothing blocks a price. Write the ${left} open ${left === 1 ? "point" : "points"} into your offer.` : "Nothing blocks a price. A few lines still need a check.", blockers, risks };
  return { level: "ready", title: "Ready to build", detail: "Every decision and every situation has an answer.", blockers, risks };
}

export const settledCount = (b: Pick<Brief, "decisions">) => {
  const relevant = b.decisions.filter((d) => d.status !== "not_needed");
  return { settled: relevant.filter((d) => d.status === "confirmed").length, total: relevant.length };
};
