import { DECISION, TECHNICAL, type DecisionId } from "./decisions";
import { openAssumptions } from "./assumptions";
import type { Ambiguity, Brief, Check, Contradiction, DecisionState, Question } from "./schema";
import { overlaps, stems } from "./text";

/** Never send a client more than this many questions at once. */
export const MAX_FIRST_QUESTIONS = 6;
/** Situations are what clients forget most, so they always get room beside the basics. */
const ROOM_FOR_CHECKS = 3;
/** Even when the user picks questions by hand, a longer list gets ignored. */
export const MAX_PICKED = 10;

const priority = (w: number): Question["priority"] => (w >= 70 ? "high" : w >= 56 ? "medium" : "low");

/** A contradiction about one of these already asks the client for that decision. */
export const TOPIC: Partial<Record<string, RegExp>> = { deadline: /\bdates?\b/i, payment: /\bpay/i, pages: /\bpages?\b/i, budget: /\bbudget/i };

export function rankQuestions(input: {
  contradictions: (Contradiction & { question: string })[];
  ambiguities: (Ambiguity & { question: string })[];
  decisions: DecisionState[];
  custom: Map<DecisionId, string>;
  checks: Check[];
}): Question[] {
  const out: Question[] = [];
  const add = (text: string, why: string, weight: number, related: Question["related"], options: string[] = []) => {
    if (text && !out.some((q) => q.text.toLowerCase() === text.toLowerCase()))
      out.push({ id: `q-${related.kind}-${related.id}`, text, why, weight, priority: priority(weight), related, origin: "client", answer: "", options, ask: "auto" });
  };

  for (const c of input.contradictions) add(c.question, "The message says two different things, so work cannot start on either.", 100, { kind: "contradiction", id: c.id, label: c.summary }, [c.a.quote, c.b.quote]);

  const covered = new Set<string>();
  for (const d of input.decisions) {
    if (d.status !== "missing" && d.status !== "unclear") continue;
    if (d.evidence && input.contradictions.some((c) => overlaps(c.a, d.evidence!) || overlaps(c.b, d.evidence!))) continue;
    const info = DECISION[d.id];
    // One question per point: a vague word that caused an unclear decision is asked about once.
    const cause = d.evidence && input.ambiguities.filter((a) => a.evidence && overlaps(a.evidence, d.evidence!));
    if (cause) cause.forEach((a) => covered.add(a.id));
    // Our own question comes with short answers. The reader's question is better when the client already said something.
    const own = d.status === "missing" && !!info.choices;
    const text = own ? info.question : input.custom.get(d.id) || (cause && cause.length === 1 ? cause[0].question : "") || info.question;
    // Technical points the client never mentioned are listed, but should not push out plain questions.
    const weight = d.status === "missing" && TECHNICAL.has(d.id) ? Math.min(info.weight, 50) : info.weight;
    add(text, info.why, weight, { kind: "decision", id: d.id, label: info.label }, text === info.question ? info.choices : cause?.length === 1 && text === cause[0].question ? cause[0].meanings : []);
  }
  for (const a of input.ambiguities) if (!covered.has(a.id)) add(a.question, a.why, 57, { kind: "ambiguity", id: a.id, label: `“${a.phrase}”` }, a.meanings);
  input.checks.filter((c) => c.status === "open").forEach((c, i) => { const q = checkQuestion(c, i); add(q.text, q.why, q.weight, q.related, q.options); });

  return out.sort((a, b) => b.weight - a.weight);
}

/** The client sees the scene first, because it is easier to answer about a moment than about a rule. */
export const checkQuestion = (c: Check, i: number): Question => ({
  id: `q-check-${c.id}`, text: `${c.scene} ${c.question}`.trim(), why: c.risk, weight: 84 - Math.min(i, 8), priority: "high",
  related: { kind: "check", id: c.id, label: "Situation" }, origin: c.kind === "own" ? "user" : "client", answer: "", options: c.options, ask: "auto",
});

/** A question is answered once the point it asks about is settled. */
export function isAnswered(b: Brief, q: Question): boolean {
  if (q.related.kind === "decision") return b.decisions.some((d) => d.id === q.related.id && (d.status === "confirmed" || d.status === "not_needed"));
  if (q.related.kind === "contradiction") return b.contradictions.some((c) => c.id === q.related.id && c.resolution.trim() !== "");
  if (q.related.kind === "ambiguity") return b.ambiguities.some((a) => a.id === q.related.id && a.answer.trim() !== "");
  if (q.related.kind === "check") return b.checks.some((c) => c.id === q.related.id && c.status === "settled");
  return q.answer.trim() !== "";
}

/** Already covered by a shared guess the user has chosen to say out loud. */
export const isAssumed = (b: Brief, q: Question) =>
  q.related.kind === "decision" && openAssumptions(b).some((a) => a.decision === q.related.id);

export const openQuestions = (b: Brief) => b.questions.filter((q) => q.text.trim() && !isAnswered(b, q) && !isAssumed(b, q));

const FILLER = new Set(stems("a an the of to in on at for and or with is are be it this that they them we our you your i my as by from will should must need want have has do does can could would like when what which who how where mean say one"));
const subject = (q: Question) => new Set(stems(q.text).filter((s) => !FILLER.has(s)));

/** True when a question mostly repeats one already being asked. A decision is compared only with contradictions, because decisions differ from each other. */
function repeats(q: Question, asked: Question[]): boolean {
  const mine = subject(q);
  return asked.some((a) => {
    if (q.related.kind === "decision" && a.related.kind !== "contradiction") return false;
    if (a.related.kind === "contradiction" && q.related.kind === "decision" && TOPIC[q.related.id]?.test(a.text)) return true;
    const other = subject(a);
    const same = (x: string, y: string) => x === y || (x.length > 3 && y.length > 3 && (x.startsWith(y) || y.startsWith(x)));
    const shared = [...mine].filter((s) => [...other].some((o) => same(s, o))).length;
    return shared >= 3 && shared >= Math.min(mine.size, other.size) / 2;
  });
}

/** The few questions that go into the client message. A repeat stays in the full list only. */
export function firstQuestions(b: Brief): Question[] {
  const open = openQuestions(b).filter((q) => q.ask !== "never");
  const out = open.filter((q) => q.ask === "always").slice(0, MAX_PICKED);
  const take = (list: Question[], limit: number) => { for (const q of list) if (out.length < limit && !out.includes(q) && !repeats(q, out)) out.push(q); };
  const checks = open.filter((q) => q.related.kind === "check" && !out.includes(q));
  const others = open.filter((q) => q.related.kind !== "check");
  const room = Math.min(checks.length, ROOM_FOR_CHECKS);
  take(others, MAX_FIRST_QUESTIONS - room);
  take(checks, MAX_FIRST_QUESTIONS);
  take(others, MAX_FIRST_QUESTIONS);
  return out.sort((x, y) => y.weight - x.weight);
}
