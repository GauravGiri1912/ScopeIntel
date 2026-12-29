/**
 * What most builders assume without saying so. A fixed list, so no AI is needed. In our own test the
 * same few guesses came back again and again, for example two rounds of changes in 140 of 140 AI-made plans.
 * An assumption is said out loud in the client message and stays "to be confirmed" until the client answers.
 */
import { DECISION, type DecisionId } from "./decisions";
import type { Assumption, Brief } from "./schema";

const USUAL: [DecisionId, string][] = [["done", "listed"], ["platform", "web"], ["approver", "writer"], ["revisions", "2"], ["hosting", "client-pays"], ["upkeep", "client"]];

export const usualAssumptions = (decisions: Brief["decisions"]): Assumption[] =>
  USUAL.filter(([id]) => decisions.some((d) => d.id === id && d.status === "missing"))
    .map(([decision, option]) => ({ decision, text: DECISION[decision].options.find((o) => o.id === option)!.assume, include: true }));

/** Assumptions the user wants to say, for decisions that are still open. */
export const openAssumptions = (b: Pick<Brief, "assumptions" | "decisions">) =>
  b.assumptions.filter((a) => a.include && a.text.trim() && b.decisions.some((d) => d.id === a.decision && (d.status === "missing" || d.status === "unclear")));
