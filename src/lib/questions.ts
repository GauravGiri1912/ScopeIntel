import { DECISION, type DecisionId } from "./decisions";
import type { Ambiguity, Brief, Contradiction, DecisionState, Question } from "./schema";
import { overlaps } from "./text";

/** Never send a client more than this many questions at once. */
export const MAX_FIRST_QUESTIONS = 5;

const priority = (w: number): Question["priority"] => (w >= 70 ? "high" : w >= 56 ? "medium" : "low");

export function rankQuestions(input: {
  contradictions: (Contradiction & { question: string })[];
  ambiguities: (Ambiguity & { question: string })[];
  decisions: DecisionState[];
  custom: Map<DecisionId, string>;
}): Question[] {
  const out: Question[] = [];
  const add = (text: string, why: string, weight: number, related: Question["related"]) => {
    if (text && !out.some((q) => q.text.toLowerCase() === text.toLowerCase()))
      out.push({ id: `q-${related.kind}-${related.id}`, text, why, weight, priority: priority(weight), related, origin: "client" });
  };

  for (const c of input.contradictions) add(c.question, "The message says two different things, so work cannot start on either.", 100, { kind: "contradiction", id: c.id, label: c.summary });

  const covered = new Set<string>();
  for (const d of input.decisions) {
    if (d.status !== "missing" && d.status !== "unclear") continue;
    if (d.evidence && input.contradictions.some((c) => overlaps(c.a, d.evidence!) || overlaps(c.b, d.evidence!))) continue;
    const info = DECISION[d.id];
    // One question per point: a vague word that caused an unclear decision is asked about once.
    const cause = d.evidence && input.ambiguities.filter((a) => a.evidence && overlaps(a.evidence, d.evidence!));
    if (cause) cause.forEach((a) => covered.add(a.id));
    const text = input.custom.get(d.id) || (cause && cause.length === 1 ? cause[0].question : "") || info.question;
    add(text, info.why, info.weight, { kind: "decision", id: d.id, label: info.label });
  }
  for (const a of input.ambiguities) if (!covered.has(a.id)) add(a.question, a.why, 57, { kind: "ambiguity", id: a.id, label: `“${a.phrase}”` });

  return out.sort((a, b) => b.weight - a.weight);
}

/** A question is answered once its decision is settled or its contradiction resolved. */
export function isAnswered(b: Brief, q: Question): boolean {
  if (q.related.kind === "decision") return b.decisions.some((d) => d.id === q.related.id && (d.status === "confirmed" || d.status === "not_needed"));
  if (q.related.kind === "contradiction") return b.contradictions.some((c) => c.id === q.related.id && c.resolution.trim() !== "");
  return false;
}

/** Already covered by a shared guess the user has chosen to say out loud. */
export const isAssumed = (b: Brief, q: Question) =>
  q.related.kind === "decision" && b.blindSpots.some((s) => s.kind === "shared" && s.include && s.decision === q.related.id);

export const openQuestions = (b: Brief) => b.questions.filter((q) => q.text.trim() && !isAnswered(b, q) && !isAssumed(b, q));
export const firstQuestions = (b: Brief) => openQuestions(b).slice(0, MAX_FIRST_QUESTIONS);
