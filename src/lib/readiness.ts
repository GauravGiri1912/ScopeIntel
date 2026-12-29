/** Is it safe to price and start? Decided by rules anyone can check. No score, and no AI. */
import { openAssumptions } from "./assumptions";
import { DECISION, isBlocking } from "./decisions";
import type { Brief } from "./schema";

export interface Reason { id: string; text: string; view: "requirements" | "checks" | "client" }
export interface Readiness { level: "blocked" | "assumed" | "ready"; title: string; detail: string; blockers: Reason[]; risks: Reason[] }

export function readiness(b: Brief): Readiness {
  const assumed = new Set(openAssumptions(b).map((a) => a.decision));
  const open = b.decisions.filter((d) => d.status === "missing" || d.status === "unclear");
  const blockers: Reason[] = [
    ...b.contradictions.filter((c) => !c.resolution.trim()).map((c) => ({ id: c.id, text: c.summary, view: "requirements" as const })),
    ...open.filter((d) => isBlocking(d.id) && !assumed.has(d.id)).map((d) => ({ id: `dec-${d.id}`, text: `${DECISION[d.id].label}: ${d.status === "unclear" ? "mentioned, but not settled" : "not mentioned"}`, view: "checks" as const })),
  ];
  const risks: Reason[] = [
    ...b.checks.filter((c) => c.status === "open").map((c) => ({ id: c.id, text: `${c.scene} ${c.question}`, view: "checks" as const })),
    ...open.filter((d) => assumed.has(d.id)).map((d) => ({ id: `dec-${d.id}`, text: `Assumed: ${b.assumptions.find((a) => a.decision === d.id)!.text}`, view: "checks" as const })),
    ...open.filter((d) => !isBlocking(d.id) && !assumed.has(d.id)).map((d) => ({ id: `dec-${d.id}`, text: `${DECISION[d.id].label} is open`, view: "checks" as const })),
    ...b.ambiguities.filter((a) => !a.answer.trim()).map((a) => ({ id: a.id, text: `“${a.phrase}” can mean different things`, view: "requirements" as const })),
    ...b.deliverables.filter((d) => d.flag).map((d) => ({ id: d.id, text: `Recheck “${d.text}”`, view: "requirements" as const })),
  ];
  const n = blockers.length;
  if (n) return { level: "blocked", title: "Not safe to price yet", detail: `${n} ${n === 1 ? "point decides" : "points decide"} the price or the date, and ${n === 1 ? "it is" : "they are"} still open.`, blockers, risks };
  if (risks.length) return { level: "assumed", title: "You can price it, with conditions", detail: `Nothing blocks a price. Write the ${risks.length} open ${risks.length === 1 ? "point" : "points"} into your offer.`, blockers, risks };
  return { level: "ready", title: "Ready to build", detail: "Every decision and every situation has an answer.", blockers, risks };
}

export const settledCount = (b: Pick<Brief, "decisions">) => {
  const relevant = b.decisions.filter((d) => d.status !== "not_needed");
  return { settled: relevant.filter((d) => d.status === "confirmed").length, total: relevant.length };
};
