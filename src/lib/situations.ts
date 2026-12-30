/**
 * Everyday situations: try the project out before it is built.
 * The seven kinds are fixed here. The AI only fits them to a project, and a situation passes
 * only when the client's own words settle it. The same situations run again after every reply.
 */
import { putOff } from "./fit";
import { findHedge, INSTRUCTION_LIKE } from "./lexicon";
import type { Brief, Check, Evidence, Verdict } from "./schema";
import { clauseAt, locate, sentenceAt, slice } from "./text";

export const KINDS = {
  cancel: { label: "Plans change", hint: "somebody cancels, changes their mind or wants money back" },
  runout: { label: "Not available", hint: "something runs out, is full, is late or is not available" },
  work: { label: "Daily work", hint: "who does the regular work, such as entering the first content or updating it" },
  cannot: { label: "Cannot use it", hint: "somebody who cannot or will not use it the normal way" },
  access: { label: "Who is allowed", hint: "who is allowed in or allowed to do something, and how they are recognised" },
  promise: { label: "What is promised", hint: "what a number, price or date shown on screen really promises" },
  existing: { label: "What they have now", hint: "what happens to things the client already has" },
} as const;
export type Kind = keyof typeof KINDS;
export const KIND_IDS = Object.keys(KINDS) as [Kind, ...Kind[]];
export const kindLabel = (k: Check["kind"]) => (k === "said" ? "Already answered" : k === "own" ? "Added by you" : KINDS[k].label);

/** Without AI: one plain version of each kind, used only when the message talks about something it fits. */
const PLAIN: { kind: Kind; when: RegExp; scene: string; question: string; options: string[]; risk: string }[] = [
  { kind: "cancel", when: /\b(?:order|book|buy|sell|pay|join|appointment|reserv|subscri|ticket)\w*/i, scene: "Someone cancels the day before.", question: "Do they get their money back?", options: ["Yes, all of it", "They can move the date", "No money back"], risk: "Refunds and date changes need extra work that nobody has priced." },
  { kind: "runout", when: /\b(?:order|sell|shop|store|product|stock|menu|class|seat|slot|book)\w*/i, scene: "Something is sold out or fully booked.", question: "What should people see?", options: ["Hide it", "Show it as sold out", "Let them join a waiting list"], risk: "People pay for something that is not available." },
  { kind: "work", when: /./, scene: "Something needs updating every week.", question: "Who does that?", options: ["We will", "You do it for a fee"], risk: "Both sides expect the other to do it." },
  { kind: "access", when: /\b(?:log ?in|account|member|staff|student|patient|admin|teacher|customer)\w*/i, scene: "A new person needs access.", question: "Who lets them in?", options: ["Anyone can join", "We approve each person"], risk: "The wrong people see things they should not." },
  { kind: "cannot", when: /\b(?:online|website|app|order|book)\w*/i, scene: "Someone prefers to phone.", question: "How is their request recorded?", options: ["We add it ourselves", "Phone requests stay separate"], risk: "Phone and online requests clash." },
  { kind: "existing", when: /\b(?:replace|old|existing|current|move|redesign|redo)\b/i, scene: "The new version goes live.", question: "What happens to what you have now?", options: ["Move everything across", "Start fresh"], risk: "Moving old content can take longer than building." },
];
export const plainChecks = (source: string): Omit<Check, "id">[] =>
  PLAIN.filter((p) => p.when.test(source)).slice(0, 4).map(({ kind, scene, question, options, risk }) => ({ kind, scene, question, options, risk, status: "open", answer: "", evidence: null, note: "", by: "client" }));

/** The client's own words, newest first, because a later answer replaces an earlier one. */
const texts = (b: Pick<Brief, "source" | "replies">) => [...b.replies.map((r) => ({ msg: r.id as string | undefined, text: r.text })).reverse(), { msg: undefined, text: b.source }];
function find(b: Pick<Brief, "source" | "replies">, quote: string): Evidence | null {
  for (const { msg, text } of texts(b)) {
    const s = locate(text, quote);
    if (s) return { quote: slice(text, s), ...s, ...(msg ? { msg } : {}) };
  }
  return null;
}
const age = (b: Pick<Brief, "replies">, e: Evidence | null) => (e?.msg ? b.replies.findIndex((r) => r.id === e.msg) : -1);
const doubtIn = (b: Pick<Brief, "source" | "replies">, e: Evidence): string => {
  const text = e.msg ? (b.replies.find((r) => r.id === e.msg)?.text ?? "") : b.source;
  const sentence = slice(text, sentenceAt(text, e));
  if (INSTRUCTION_LIKE.test(sentence)) return "This sentence looks like an instruction to the tool, not an answer.";
  const hedge = findHedge(slice(text, clauseAt(text, e)), sentence);
  return !hedge ? putOff(e.quote) : hedge === "?" ? "The client asked this as a question." : `“${hedge}” makes this uncertain.`;
};

/**
 * Decides each situation from what the AI judge returned. A verdict only ever changes with proof:
 * - no quote from the client, no pass;
 * - once settled, it opens again only when later words from the client put it in doubt.
 */
export type Told = Verdict & { /** The client picked one of our short answers, so no word in it can make it doubtful. */ tapped?: boolean };
export function decide(b: Pick<Brief, "source" | "replies">, c: Check, v: Told | undefined): Check {
  if (!v) return c;
  const found = v.settled && v.answer.trim() ? find(b, v.quote) : null;
  const e = found && c.refused?.includes(found.quote) ? null : found;
  const doubt = e && !v.tapped ? doubtIn(b, e) : "";
  if (e && !doubt) {
    // Only newer proof replaces proof. Older words, or the same words in another wording, are no new answer.
    if (c.status === "settled" && c.evidence && age(b, c.evidence) >= age(b, e)) return c;
    // What the user wrote by hand gives way only to the client's latest message.
    if (c.status === "settled" && c.by === "user" && (!e.msg || age(b, e) < b.replies.length - 1)) return c;
    const before = c.status !== "settled" ? undefined : c.seen === false ? c.before : c.answer;
    return { ...c, status: "settled", answer: v.answer.replace(/\s+/g, " ").trim(), evidence: e, note: "", by: "client", ...(e.msg ? { seen: false, before } : {}) };
  }
  if (c.status === "settled") {
    const later = v.doubt.trim() ? find(b, v.doubt) : null;
    if (later && c.by === "client" && age(b, later) > age(b, c.evidence)) return { ...c, status: "open", answer: "", evidence: null, seen: undefined, before: undefined, note: `The client later wrote “${later.quote}”.` };
    return c;
  }
  return { ...c, note: doubt || c.note };
}

/** A tapped answer is certain. A typed one is judged like any other words, and counts by itself only when no judge was there. */
export function judgedOver(direct: Told[], judge: Told[]): Told[] {
  const kept = direct.filter((d) => d.tapped || !judge.some((v) => v.id === d.id));
  return [...kept, ...judge.filter((v) => !kept.some((d) => d.id === v.id))];
}

/** Runs all verdicts and records the result, so every run can be compared with the one before. */
export function applyRun(b: Brief, verdicts: Told[], trigger: string, id: string): Brief {
  const checks = b.checks.map((c) => decide(b, c, verdicts.find((v) => v.id === c.id)));
  const run = { id, at: new Date().toISOString(), trigger, results: checks.map(({ id: check, status, answer }) => ({ check, status, answer })) };
  return { ...b, checks, runs: [...b.runs, run] };
}

/** What moved between a run and the one before it. */
export function runDiff(b: Pick<Brief, "runs" | "checks">, index: number) {
  const now = b.runs[index], before = b.runs[index - 1];
  const was = (id: string) => before?.results.find((r) => r.check === id);
  const pick = (test: (r: (typeof now)["results"][number]) => boolean) => (now?.results ?? []).filter(test).map((r) => b.checks.find((c) => c.id === r.check)).filter((c): c is Check => !!c);
  return {
    settled: pick((r) => r.status === "settled" && was(r.check)?.status === "open"),
    reopened: pick((r) => r.status === "open" && was(r.check)?.status === "settled"),
    changed: pick((r) => r.status === "settled" && was(r.check)?.status === "settled" && was(r.check)!.answer !== r.answer),
  };
}
