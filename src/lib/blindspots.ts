/**
 * Blind-Spot Check. Five AI builders plan the job separately. Code compares the plans.
 * Different plans mean a real choice, so ask. Identical plans mean a hidden assumption, so say it.
 */
import { z } from "zod";
import { DECISION, type DecisionId } from "./decisions";
import type { BlindSpot, Brief } from "./schema";

export const BUILDERS = [
  { id: "freelancer", label: "Budget freelancer", persona: "a solo freelancer who builds quick, low-cost sites for local shops" },
  { id: "shop", label: "Online shop expert", persona: "an e-commerce specialist who builds online stores" },
  { id: "designer", label: "Brand designer", persona: "a brand and visual designer who cares most about custom look and feel" },
  { id: "agency", label: "Agency lead", persona: "a lead at a 6-person agency with fixed processes and packages" },
  { id: "engineer", label: "Software engineer", persona: "a software engineer who builds custom web apps" },
] as const;

/** Below this many plans, agreement says too little. */
export const MIN_PLANS = 4;
/** A client will not read a long list, so only the assumptions that matter most start switched on. */
export const MAX_ASSUMPTIONS = 6;

export const planSchema = (open: DecisionId[]) =>
  z.object(Object.fromEntries(open.map((id) => [id, z.enum(DECISION[id].options.map((o) => o.id) as [string, ...string[]])])));
export type Plan = { builder: string; choices: Record<string, string> };

export const optionOf = (id: DecisionId, option: string) => DECISION[id].options.find((o) => o.id === option);

export function comparePlans(open: DecisionId[], plans: Plan[]): BlindSpot[] {
  if (plans.length < MIN_PLANS) return [];
  const spots = open.map((decision) => {
    const votes = plans.map((p) => ({ builder: p.builder, option: p.choices[decision] }));
    const shared = votes.every((v) => v.option === votes[0].option);
    return { decision, kind: shared ? "shared" : "split", votes, assumption: shared ? optionOf(decision, votes[0].option)!.assume : "", include: false } satisfies BlindSpot as BlindSpot;
  });
  const top = spots.filter((s) => s.kind === "shared").sort((a, b) => DECISION[b.decision].weight - DECISION[a.decision].weight).slice(0, MAX_ASSUMPTIONS);
  return spots.map((s) => ({ ...s, include: top.includes(s) }));
}

/**
 * Used when no AI is available: the two guesses that were near-universal in our own test of
 * AI-made plans (2 revision rounds in 140 of 140, client can edit in 117 of 120).
 */
export function commonAssumptions(open: DecisionId[]): BlindSpot[] {
  const known: [DecisionId, string][] = [["revisions", "2"], ["upkeep", "client"]];
  return known.filter(([d]) => open.includes(d)).map(([decision, option]) => ({
    decision, kind: "shared", votes: [], assumption: optionOf(decision, option)!.assume, include: true,
  }));
}

export const settledCount = (b: Brief) => {
  const relevant = b.decisions.filter((d) => d.status !== "not_needed");
  return { settled: relevant.filter((d) => d.status === "confirmed").length, total: relevant.length };
};
