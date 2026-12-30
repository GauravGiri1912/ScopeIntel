/**
 * What happens when the client replies. The AI only points at things: this quote answers that point.
 * Everything that changes the brief is decided and written here, by plain code, after the user accepts it.
 */
import { newId } from "./assemble";
import { openAssumptions } from "./assumptions";
import { facts, findConflicts } from "./conflicts";
import { DECISION, VAGUE_MATTERS, type DecisionId } from "./decisions";
import { bareYes, categorise, offTopic, putOff, topicOf } from "./fit";
import { evidenceAt, runGate } from "./gate";
import { findHedge, findVague, INSTRUCTION_LIKE, isNegative } from "./lexicon";
import { messageOf } from "./output";
import { checkQuestion, TOPIC } from "./questions";
import type { Ambiguity, Brief, Contradiction, Evidence, Proposal, Reply, ReplyReading, ReplyRequest, Requirement, Target } from "./schema";
import type { Told } from "./situations";
import { clauseAt, locate, overlaps, sentenceAt, sentences, slice, stems, type Span } from "./text";

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const bare = (s: string) => clean(s).replace(/[.!]$/, "");
const inside = (a: Span, b: Span) => a.start >= b.start && a.end <= b.end;

/** The text a quote was taken from: the original request, or one of the replies. */
export const textOf = (b: Brief, msg?: string) => (msg ? (b.replies.find((r) => r.id === msg)?.text ?? "") : b.source);
const touch = (a: Evidence | null, b: Evidence | null) => !!a && !!b && a.msg === b.msg && overlaps(a, b);
/** Rests on the same words, and not only on a sentence that happens to contain them both. */
const sameWords = (a: Evidence | null, b: Evidence | null) => touch(a, b) && (inside(a!, b!) || inside(b!, a!));

/* ---------- 1. What the reply could be about ---------- */

export interface Point { ref: string; target: Target; text: string; assumption: string }
export interface Points { open: Point[]; settled: Point[]; work: { ref: string; id: string; text: string }[] }
/** `at` says where the quote starts, when code already knows, because short answers such as "Yes" can appear twice. */
export type Reading = Omit<ReplyReading, "answers" | "impacts"> & { answers: (ReplyReading["answers"][number] & { at?: number; tapped?: boolean })[]; impacts?: ReplyReading["impacts"] };

export function replyPoints(b: Brief): Points {
  const open: Omit<Point, "ref">[] = [];
  const settled: Omit<Point, "ref">[] = [];
  const asked = (kind: Target["kind"], id: string) => b.questions.find((q) => q.related.kind === kind && q.related.id === id)?.text ?? "";
  const add = (list: typeof open, kind: Target["kind"], id: string, text: string, assumption = "") => list.push({ target: { kind, id }, text: clean(text).slice(0, 3000), assumption: assumption.slice(0, 400) });

  for (const c of b.contradictions) if (!c.resolution.trim()) add(open, "contradiction", c.id, `${c.summary} Side a: “${c.a.quote}”. Side b: “${c.b.quote}”. ${asked("contradiction", c.id)}`);
  for (const d of b.decisions) {
    const label = DECISION[d.id].label;
    if (d.status === "confirmed") add(settled, "decision", d.id, `${label}: ${d.answer}`);
    else if (d.status !== "not_needed") {
      const guess = openAssumptions(b).find((s) => s.decision === d.id);
      add(open, "decision", d.id, `${label}. ${asked("decision", d.id) || DECISION[d.id].question}${d.evidence ? ` Earlier they wrote: “${d.evidence.quote}”.` : ""}`, guess?.text);
    }
  }
  for (const a of b.ambiguities) if (!a.answer.trim() && a.phrase.trim()) add(open, "ambiguity", a.id, `What they mean by “${a.phrase}”. ${asked("ambiguity", a.id)}`);
  for (const q of b.questions) if (q.related.kind === "user" && q.text.trim() && !q.answer.trim()) add(open, "question", q.id, q.text);
  for (const c of b.checks) if (c.status === "open") add(open, "check", c.id, `${c.scene} ${c.question}`);
  for (const r of b.requirements) {
    if (!r.text.trim()) continue;
    if (r.status === "confirmed") add(settled, "requirement", r.id, r.text);
    // A vague word or a contradiction already has its own entry above.
    else if (!b.ambiguities.some((a) => !a.answer && touch(a.evidence, r.evidence)) && !b.contradictions.some((c) => !c.resolution && (touch(c.a, r.evidence) || touch(c.b, r.evidence))))
      add(open, "requirement", r.id, `Uncertain so far: “${r.text}” Do they want it?`);
  }
  const number = (list: typeof open, p: string) => list.slice(0, 150).map((x, i) => ({ ref: `${p}${i + 1}`, ...x }));
  return { open: number(open, "P"), settled: number(settled, "K"), work: b.deliverables.filter((d) => d.text.trim()).slice(0, 60).map((d, i) => ({ ref: `W${i + 1}`, id: d.id, text: d.text })) };
}

export const replyRequest = (b: Brief, reply: string, points: Points): ReplyRequest => {
  const plain = ({ ref, text, assumption }: Point) => ({ ref, text, assumption });
  return { reply, message: (b.sent || messageOf(b)).slice(0, 20_000), open: points.open.map(plain), settled: points.settled.map(plain), work: points.work.map(({ ref, text }) => ({ ref, text: text.slice(0, 3000), assumption: "" })) };
};

/** Without AI: match "1. yes" to question 1 of the message that was sent. Anything else is left for the user. */
export function basicReading(b: Brief, reply: string, points: Points): Reading {
  const out: Reading = { answers: [], changes: [], additions: [] };
  const asked = new Map([...(b.sent || messageOf(b)).matchAll(/^(\d{1,2})\.\s+(.+)$/gm)].map((m) => [m[1], m[2].trim()]));
  const marks = [...reply.matchAll(/(?:^|\s)(\d{1,2})[.)]\s+(?=\S)/g)];
  marks.forEach((m, i) => {
    const at = m.index + m[0].length;
    const quote = reply.slice(at, marks[i + 1]?.index ?? reply.length).split("\n")[0].trim();
    const q = b.questions.find((x) => x.text.trim() === asked.get(m[1]));
    const id = q && (q.related.kind === "user" ? q.id : q.related.id);
    const p = points.open.find((x) => x.target.id === id);
    if (p && quote) out.answers.push({ ref: p.ref, quote, at, settles: true, agrees: false, side: "none" });
  });
  return out;
}

/* ---------- Answers from the client's own page: code knows which question each one belongs to ---------- */

export const AGREE = "Yes, that is fine";
/** Sent when the client says no to a guess and gives no reason. */
export const DISAGREE = "No, this needs to change";
export const UNSURE = "Not sure yet";
export interface ClientAnswer { id: string; text: string; unsure: boolean }

/** Turns tapped and typed answers into one numbered reply. No AI is needed to match them. */
export function linkReading(b: Brief, items: { id: string; kind: "question" | "assumption" }[], answers: ClientAnswer[], extra: string, points: Points) {
  let text = "";
  const reading: Reading = { answers: [], changes: [], additions: [] };
  items.forEach((item, i) => {
    const a = answers.find((x) => x.id === item.id);
    const said = a?.unsure ? UNSURE : clean(a?.text ?? "");
    if (!said) return;
    text += `${text ? "\n" : ""}${i + 1}. `;
    const at = text.length;
    text += said;
    if (a!.unsure) return;
    const q = item.kind === "question" ? b.questions.find((x) => x.id === item.id) : undefined;
    const target = item.kind === "assumption" ? item.id : q?.related.kind === "user" ? q.id : q?.related.id;
    const p = points.open.find((x) => x.target.id === target);
    if (!p) return;
    const side = q?.related.kind === "contradiction" ? (said === clean(q.options[0] ?? "") ? "a" : said === clean(q.options[1] ?? "") ? "b" : "none") : "none";
    reading.answers.push({ ref: p.ref, quote: said, at, settles: true, tapped: !!q?.options.some((o) => clean(o) === said), agrees: item.kind === "assumption" && said === AGREE, side });
  });
  const from = text.length;
  if (extra.trim()) text += `${text ? "\n\n" : ""}${extra.trim()}`;
  return { text, reading, extraFrom: from };
}

/** Adds what the AI found in the free text at the end. Tapped answers always win over an AI reading of them. */
export function mergeExtra(reading: Reading, ai: ReplyReading, extra: string, extraFrom: number): Reading {
  const here = (x: { quote: string }) => !!locate(extra, x.quote);
  const taken = new Set(reading.answers.map((a) => a.ref));
  return {
    answers: [...reading.answers, ...ai.answers.filter((a) => here(a) && !taken.has(a.ref)).map((a) => ({ ...a, at: extraFrom }))],
    changes: ai.changes.filter(here), additions: ai.additions.filter(here), impacts: ai.impacts.filter(here),
  };
}

/** Answers that belong to a situation. Used when the AI judge is not available, or when the client tapped them. */
export const directVerdicts = (reading: Reading, points: Points): Told[] =>
  reading.answers.flatMap((a) => {
    const p = points.open.find((x) => x.ref === a.ref);
    return p?.target.kind === "check" && a.settles && (a.tapped || !putOff(a.quote)) ? [{ id: p.target.id, settled: true, answer: a.quote, quote: a.quote, doubt: "", tapped: a.tapped }] : [];
  });

/** Words that only say yes. Anything more is the client's own answer, whatever the AI calls it. */
const YES = new Set(stems("yes yeah yep ok okay fine good great perfect agreed agree correct right sure sounds looks all everything rest other others points point assumptions assumption above of the is are it its that this these those with for me us we i you your to and please thanks thank as by everything's thats go ahead works haan ha han ji sab baaki baki theek thik sahi hai h acha accha bilkul no problem issues"));
const onlyAgrees = (words: string) => stems(words).every((s) => YES.has(s)) && !/\b(?:nahi|nahin)\b/i.test(words);

/* ---------- 2. Checking what the AI pointed at ---------- */

/** Which side the client's words name. Only words that appear on one side and not the other count. */
export function sideInWords(words: string, c: Pick<Contradiction, "a" | "b" | "summary">): "a" | "b" | null {
  const [noA, noB] = [isNegative(c.a.quote), isNegative(c.b.quote)];
  // Yes against no: "no card payments" names the card, but picks the no. A "No," at the start is only a reply.
  if (noA !== noB && isNegative(words.replace(/^\W*(?:(?:and|but|so|sorry)\b\W*)?(?:no|nope)\s*[,.!]\s*/i, ""))) return noA ? "a" : "b";
  // "Not 10 April" names the side the client does not want, so words alone cannot decide.
  if (isNegative(words) && !noA && !noB) return null;
  // A word that names the topic, such as "pages", does not name a side.
  const topic = new Set(stems(c.summary).filter((s) => !/^\d/.test(s)));
  const [a, b, w] = [c.a.quote, c.b.quote, words].map((x) => new Set(stems(x)));
  const hit = (x: Set<string>, y: Set<string>) => [...x].some((s) => (/^\d/.test(s) || s.length > 3) && !topic.has(s) && !y.has(s) && w.has(s));
  const [inA, inB] = [hit(a, b), hit(b, a)];
  return inA === inB ? null : inA ? "a" : "b";
}

/** Says why these words do not settle this point, or "" when they do. */
function whyOpen(b: Brief, t: Target, quote: string, reply: string, kind: "answer" | "change"): string {
  const g = runGate({ text: quote, quote }, reply);
  // "Can you add a blog?" is a polite request, but as an answer to our question it is a question back.
  if (kind === "answer" && g.evidence && /\?\s*$/.test(slice(reply, sentenceAt(reply, g.evidence)))) return "The client asked this as a question.";
  if (g.status !== "unclear") return "";
  if (g.check !== "vague") return g.note;
  if (t.kind === "decision") return VAGUE_MATTERS.has(t.id as DecisionId) ? g.note : "";
  if (t.kind === "requirement") return g.note;
  if (t.kind === "ambiguity") {
    // "Clean and minimal" explains "modern". "Just modern" does not.
    const phrase = new Set(stems(b.ambiguities.find((a) => a.id === t.id)?.phrase ?? ""));
    const small = new Set(["just", "very", "a", "i", "we", "mean", "it", "should", "be", "is", "the", "yes", "look", "feel"]);
    return stems(quote).some((s) => !phrase.has(s) && !small.has(s)) ? "" : g.note;
  }
  return "";
}

/** One of the short answers we suggested, also when it was typed or pasted. */
const offered = (b: Brief, t: Target, words: string) => b.questions.some((q) => q.related.id === t.id && q.options.some((o) => bare(o).toLowerCase() === bare(words).toLowerCase()));

const ADDS = /\b(?:also|as well|too|another|additional(?:ly)?|in addition|plus|one more|bhi)\b/i;
const TAKES_AWAY = /\b(?:instead|no longer|not|remove|drop|replace\w*|rather than|moved|changed|cancel\w*|only)\b|n[’']t\b/i;
export function checkReply(b: Brief, text: string, reading: Reading, points: Points, engine: Reply["engine"], link?: { sent: string; share: string }): Reply {
  const id = newId("reply");
  const cards: Proposal[] = [];
  const caught: string[] = [];
  /** Sentences that try to steer the tool. They never become a card, so nobody can accept one by habit. */
  const ignored = new Set<string>();
  /** Sentences that answer a situation. situations.ts decides those, so they get no card. */
  const tested: Span[] = [];
  const at = (s: Span): Evidence => ({ ...evidenceAt(text, s), msg: id });
  const card = (p: Pick<Proposal, "kind" | "targets" | "evidence" | "firm" | "note"> & Partial<Proposal>): Proposal =>
    ({ id: newId("p"), text: "", agrees: false, side: "none", category: "functional", state: "open", impacts: [], ...p });
  /** The client says a thing once, so the user should see it once, even when it touches several lines. */
  const add = (p: Proposal) => {
    const twin = cards.find((c) => c.kind === p.kind && c.firm === p.firm && !c.agrees && !p.agrees && p.kind !== "new" && (inside(c.evidence, p.evidence) || inside(p.evidence, c.evidence)));
    if (!twin) return void cards.push(p);
    for (const t of p.targets) if (!twin.targets.some((x) => x.id === t.id)) twin.targets.push(t);
    if (inside(twin.evidence, p.evidence)) twin.evidence = p.evidence;
    if (twin.side === "none") twin.side = p.side;
  };

  for (const a of reading.answers) {
    const point = points.open.find((p) => p.ref === a.ref);
    if (!point) continue;
    const g = runGate({ text: a.quote, quote: a.quote }, text, a.at);
    if (!g.evidence) { caught.push(`An answer to “${point.text.slice(0, 70)}” was dropped, because its quote is not in the reply.`); continue; }
    if (g.check === "instruction") { ignored.add(slice(text, sentenceAt(text, g.evidence))); continue; }
    if (point.target.kind === "check") { tested.push(g.evidence); continue; }
    const words = g.evidence.quote;
    const refuses = a.agrees && (isNegative(words) || /\bnahin?\b/i.test(words));
    const agrees = a.agrees && !!point.assumption && (refuses || onlyAgrees(words));
    let note = whyOpen(b, point.target, words, text, "answer");
    if (!note && refuses) note = "These words say no, so this is not agreement.";
    if (!note && words === DISAGREE) note = "The client says no to your guess, and does not say what it should be.";
    if (!note && !a.tapped && !agrees && !offered(b, point.target, words)) {
      const id = point.target.kind === "decision" ? (point.target.id as DecisionId) : undefined;
      // Without a guess to agree with, a bare yes to a question that offers a choice says nothing.
      note = putOff(words, id) || (id && !point.assumption ? bareYes(words, b.questions.find((q) => q.related.id === id)?.text ?? DECISION[id].question) : "");
    }
    if (!note && !a.settles) note = "The client mentions this without settling it.";
    // A tapped answer was one of ours. Anything else has to be about the question before it can settle it.
    const about = point.target.kind === "decision" ? (point.target.id as DecisionId) : point.target.kind === "ambiguity" ? topicOf(b.ambiguities.find((x) => x.id === point.target.id)?.phrase ?? "") : null;
    if (!note && about && !a.tapped && !agrees && !onlyAgrees(words) && !offered(b, point.target, words)) note = offTopic(about, words);
    let side = a.side;
    if (point.target.kind === "contradiction") {
      const c = b.contradictions.find((x) => x.id === point.target.id)!;
      const named = sideInWords(words, c);
      if (named && side !== "none" && named !== side) note ||= "The AI and our word check disagree about which side the client chose.";
      else side = named ?? side;
    } else side = "none";
    add(card({ kind: "answer", targets: [point.target], evidence: at(g.evidence), firm: !note, note, agrees, side, text: agrees ? point.assumption : "" }));
  }

  // "We also want a page for classes" adds to the list of pages. Treated as a change, it would wipe out the old list.
  const extra = reading.changes.filter((c) => ADDS.test(c.quote) && !TAKES_AWAY.test(c.quote));
  const additions = [...reading.additions, ...extra.filter((c, i) => extra.findIndex((x) => x.quote === c.quote) === i && !reading.additions.some((n) => n.quote === c.quote)).map((c) => ({ text: c.quote, quote: c.quote, category: "functional" as const }))];
  for (const c of reading.changes) {
    const point = points.settled.find((p) => p.ref === c.ref);
    if (!point || extra.includes(c)) continue;
    const g = runGate({ text: c.quote, quote: c.quote }, text);
    if (!g.evidence) { caught.push(`A change to “${point.text.slice(0, 70)}” was dropped, because its quote is not in the reply.`); continue; }
    if (g.check === "instruction") { ignored.add(slice(text, sentenceAt(text, g.evidence))); continue; }
    const note = whyOpen(b, point.target, g.evidence.quote, text, "change");
    add(card({ kind: "change", targets: [point.target], evidence: at(g.evidence), firm: !note, note }));
  }

  for (const n of additions) {
    if (!n.text.trim()) continue;
    const g = runGate(n, text);
    if (!g.evidence) { caught.push(`A new request, “${clean(n.text).slice(0, 70)}”, was dropped, because its quote is not in the reply.`); continue; }
    if (g.check === "instruction") { ignored.add(slice(text, sentenceAt(text, g.evidence))); continue; }
    if (tested.some((s) => overlaps(s, g.evidence!))) continue;
    if (cards.some((c) => c.kind !== "new" && !c.agrees && (inside(g.evidence!, c.evidence) || inside(c.evidence, g.evidence!)))) continue;
    if (b.requirements.some((r) => r.text.toLowerCase() === cap(clean(g.text)).toLowerCase())) continue;
    cards.push(card({ kind: "new", targets: [], evidence: at(g.evidence), firm: g.status === "confirmed", note: g.note, text: cap(clean(g.text)), category: categorise(clean(g.text), g.evidence.quote, n.category) }));
  }

  // A point that is clearly answered needs no second card saying it was only mentioned.
  const settledIds = new Set(cards.filter((c) => c.firm).flatMap((c) => c.targets.map((t) => t.id)));
  for (const c of cards) if (!c.firm && c.kind === "answer") c.targets = c.targets.filter((t) => !settledIds.has(t.id));
  for (let i = cards.length - 1; i >= 0; i--) if (cards[i].kind !== "new" && !cards[i].targets.length) cards.splice(i, 1);

  /* The AI may miss that something new clashes with something confirmed. Dates, budgets and yes against no are found by code. */
  const told = cards.filter((c) => c.kind === "change").map((c) => c.evidence);
  for (const { target, evidence } of confirmedItems(b)) {
    const before = slice(textOf(b, evidence.msg), clauseAt(textOf(b, evidence.msg), evidence)).replace(/[.!?\s]+$/, "");
    const offset = before.length + 2;
    const across = (c: { a: Span; b: Span }) => { const [x, y] = [c.a, c.b].sort((m, n) => m.start - n.start); return x.end <= offset - 1 && y.start > offset - 1; };
    // A moved opening is looked for only when the AI has not already called it a change.
    const clash = findConflicts(`${before}.\n${text}`).find(across) ?? findConflicts(`${before}.\n${text}`, offset).find((c) => across(c) && !told.some((e) => overlaps(e, { start: c.b.start - offset, end: c.b.end - offset })));
    if (!clash) continue;
    const late = clash.a.start > clash.b.start ? clash.a : clash.b;
    const span = { start: late.start - offset, end: late.end - offset };
    if (cards.some((c) => c.targets.some((t) => t.id === target.id)) || INSTRUCTION_LIKE.test(slice(text, sentenceAt(text, span)))) continue;
    const near = cards.find((c) => c.kind !== "answer" && overlaps(c.evidence, span));
    if (near) { near.kind = "change"; near.targets.push(target); near.agrees = false; near.text = ""; }
    else {
      const e = sentenceAt(text, span);
      const note = whyOpen(b, target, slice(text, e), text, "change");
      add(card({ kind: "change", targets: [target], evidence: at(e), firm: !note, note }));
    }
  }

  /* Work the AI thinks is touched. It joins the card about the same words, as a point to check. */
  for (const i of reading.impacts ?? []) {
    const span = locate(text, i.quote);
    const line = points.settled.find((p) => p.ref === i.ref), work = points.work.find((w) => w.ref === i.ref);
    const about = line ? { kind: line.target.kind as "requirement" | "decision", id: line.target.id, label: targetLabel(b, line.target) } : work ? { kind: "deliverable" as const, id: work.id, label: work.text } : null;
    const home = span && about && i.reason.trim() ? cards.find((c) => c.kind !== "answer" && overlaps(c.evidence, span)) : undefined;
    if (home && !home.targets.some((t) => t.id === about!.id) && !home.impacts.some((x) => x.id === about!.id) && home.impacts.length < 5) home.impacts.push({ ...about!, reason: clean(i.reason).slice(0, 140) });
  }

  for (const s of ignored) caught.push(`Not used, because it looks like an instruction to the tool: “${clean(s).slice(0, 160)}”`);
  const order = { change: 0, answer: 1, new: 2 };
  cards.sort((x, y) => Number(y.firm) - Number(x.firm) || order[x.kind] - order[y.kind] || x.evidence.start - y.evidence.start);
  const unused = sentences(text)
    .filter((s) => !cards.some((c) => overlaps(sentenceAt(text, c.evidence), s)) && !tested.some((t) => overlaps(sentenceAt(text, t), s)) && slice(text, s).split(/\s+/).length > 3 && !/^(?:hi|hello|hey|thanks|thank you|sorry)\b[^,]*$/i.test(slice(text, s)))
    .map(at);
  return { id, text, at: new Date().toISOString(), engine, proposals: cards, unused, caught, sent: link?.sent ?? (b.sent || messageOf(b)), share: link?.share ?? "" };
}

const confirmedItems = (b: Brief): { target: Target; evidence: Evidence }[] => [
  ...b.requirements.flatMap((r) => (r.status === "confirmed" && r.evidence ? [{ target: { kind: "requirement" as const, id: r.id }, evidence: r.evidence }] : [])),
  ...b.decisions.flatMap((d) => (d.status === "confirmed" && d.evidence ? [{ target: { kind: "decision" as const, id: d.id }, evidence: d.evidence }] : [])),
];

/* ---------- 3. Applying an accepted point, and everything that rested on the old words ---------- */

export function targetLabel(b: Brief, t: Target): string {
  switch (t.kind) {
    case "decision": return DECISION[t.id as DecisionId]?.label ?? "";
    case "requirement": return b.requirements.find((r) => r.id === t.id)?.text ?? "";
    case "ambiguity": { const a = b.ambiguities.find((x) => x.id === t.id); return a ? `What “${a.phrase}” means` : ""; }
    case "contradiction": return b.contradictions.find((c) => c.id === t.id)?.summary ?? "";
    case "question": return b.questions.find((q) => q.id === t.id)?.text ?? "";
    case "check": { const c = b.checks.find((x) => x.id === t.id); return c ? `${c.scene} ${c.question}` : ""; }
  }
}

/** A clash on a short detail such as a date concerns its whole sentence, unless both sides share that sentence. */
function sidesOf(b: Brief, c: Contradiction) {
  const wide = (e: Evidence): Evidence => (e.end - e.start < 25 ? { ...e, ...sentenceAt(textOf(b, e.msg), e) } : e);
  const [a, z] = [wide(c.a), wide(c.b)];
  return touch(a, z) ? { a: c.a, b: c.b } : { a, b: z };
}

/** Why a line that rests on these words still cannot be confirmed, or "" when nothing stands in the way any more. */
export function stillUnclear(b: Brief, e: Evidence): string {
  const text = textOf(b, e.msg);
  const sentence = slice(text, sentenceAt(text, e));
  if (INSTRUCTION_LIKE.test(sentence)) return "This sentence looks like an instruction to the tool, not a project detail.";
  for (const c of b.contradictions) {
    const s = sidesOf(b, c);
    if (!c.resolution.trim() && (touch(s.a, e) || touch(s.b, e))) return "Another part of the message says something different.";
  }
  const hedge = findHedge(slice(text, clauseAt(text, e)), sentence);
  if (hedge) return hedge === "?" ? "The client asked this as a question." : `“${hedge}” makes this uncertain.`;
  const open = b.ambiguities.find((a) => !a.answer.trim() && touch(a.evidence, e));
  if (open) return `“${open.phrase}” can mean different things.`;
  for (const { span } of findVague(slice(text, e), sentence)) {
    const word = slice(text, e).slice(span.start, span.end);
    const answered = b.ambiguities.some((a) => a.answer.trim() && (a.phrase.toLowerCase().includes(word.toLowerCase()) || touch(a.evidence, { ...e, start: e.start + span.start, end: e.start + span.end })));
    if (!answered) return `“${word}” can mean different things.`;
  }
  return "";
}

/** "A firm limit" answers a question about "around ₹60,000", so the figure stays in the answer. */
const withFigure = (old: Evidence | null, words: string) => (old && /\d/.test(old.quote) && !/\d/.test(words) ? `${bare(old.quote)}: ${words}` : words);

export function applyProposal(before: Brief, p: Proposal): { brief: Brief; effects: string[] } {
  const b = structuredClone(before);
  const found = new Set<string>();
  const effects = { push: (s: string) => void found.add(s), has: (s: string) => found.has(s) };
  const words = bare(p.evidence.quote);
  const said = `“${words}”`;
  const status = p.firm ? ("confirmed" as const) : ("unclear" as const);
  const isTarget = (id: string) => p.targets.some((t) => t.id === id);
  const targets = p.targets.filter((t) => targetLabel(b, t));
  const label = targets.map((t) => targetLabel(b, t)).join(" · ");
  let was = "";

  const askAgain = (id: DecisionId) => {
    if (b.questions.some((q) => q.related.id === id)) return;
    const d = DECISION[id];
    b.questions.push({ id: `q-decision-${id}`, text: d.question, why: d.why, weight: d.weight, priority: d.weight >= 70 ? "high" : "medium", related: { kind: "decision", id, label: d.label }, origin: "client", answer: "", options: d.choices ?? [], ask: "auto" });
    b.questions.sort((x, y) => y.weight - x.weight);
  };
  const doubt = `The client later wrote ${said}. Check this line.`;
  const replaceLine = (r: Requirement) => {
    if (isNegative(words) !== isNegative(r.text)) r.category = isNegative(words) ? "exclusion" : "functional";
    r.note = `Before: “${bare(r.text)}”.`;
    Object.assign(r, { text: cap(words), evidence: p.evidence, status, origin: "client" });
  };
  /** An unclear line whose missing piece has just been answered. */
  const settleLine = (r: Requirement, asked: Evidence | null, why: string, topic = "") => {
    const reason = stillUnclear(b, r.evidence!);
    if (reason) { r.note = reason; return; }
    const known = new Set(stems(r.evidence!.quote));
    // Choosing a side confirms that side as written. An answer about a vague figure replaces it: "₹60,000 at most" is not "around ₹60,000".
    const newNumber = !!asked && (/\d/.test(words) || !/\d/.test(r.evidence!.quote)) && (/\d/.test(r.evidence!.quote) || stems(words).some((s) => /^\d/.test(s) && !known.has(s)));
    if (!newNumber) { r.status = "confirmed"; r.note = why; effects.push(`“${bare(r.text)}” becomes Confirmed.`); return; }
    // A new figure replaces a line that was only about the old one. A longer line is left for the user to reword.
    if (r.evidence!.end - r.evidence!.start > asked.end - asked.start + 25) { r.note = `The client now says ${said}. Reword this line to match.`; effects.push(`“${bare(r.text)}” needs rewording.`); return; }
    effects.push(`“${bare(r.text)}” is replaced by ${said}.`);
    replaceLine(r);
    if (topic && !words.toLowerCase().includes(topic.toLowerCase())) r.text = `${topic}: ${words}`;
  };
  const answerPhrase = (a: Ambiguity) => { a.answer = words; a.answeredBy = p.evidence; };
  /** Lines that were confirmed by words the client has now changed. They are lowered, never rewritten by guess. */
  const unsettle = (old: Evidence | null, oldText: string) => {
    const now = facts(words);
    const gone = [...facts(oldText)].filter((f) => !now.has(f));
    const rested = (e: Evidence | null, text: string) => sameWords(e, old) || gone.some((f) => facts(text).has(f));
    for (const r of b.requirements) if (r.status === "confirmed" && !isTarget(r.id) && rested(r.evidence, `${r.text} ${r.evidence?.quote ?? ""}`)) { r.status = "unclear"; r.note = doubt; effects.push(`“${bare(r.text)}” goes back to Unclear.`); }
    for (const d of b.decisions) if (d.status === "confirmed" && !isTarget(d.id) && rested(d.evidence, d.answer)) { d.status = "unclear"; d.note = doubt; askAgain(d.id); effects.push(`Key decision “${DECISION[d.id].label}” goes back to Unclear.`); }
    for (const d of b.deliverables) if (rested(d.evidence, `${d.text} ${d.evidence?.quote ?? ""}`)) { d.flag = doubt; effects.push(`Deliverable “${bare(d.text)}” needs a check.`); }
    for (const c of b.checks) if (c.status === "settled" && c.by === "client" && c.evidence?.msg !== p.evidence.msg && rested(c.evidence, `${c.answer} ${c.evidence?.quote ?? ""}`)) {
      Object.assign(c, { status: "open", answer: "", evidence: null, seen: undefined, before: undefined, note: `The client later wrote ${said}.` });
      if (!b.questions.some((q) => q.related.id === c.id)) b.questions.push(checkQuestion(c, 0));
      effects.push(`Situation “${bare(c.scene)}” is open again.`);
    }
  };

  for (const t of targets) {
    if (t.kind === "contradiction") {
      const c = b.contradictions.find((x) => x.id === t.id)!;
      if (!p.firm) continue;
      const sides = sidesOf(b, c);
      c.resolution = words; c.resolvedBy = p.evidence;
      const [win, lose] = p.side === "a" ? [sides.a, sides.b] : p.side === "b" ? [sides.b, sides.a] : [null, null];
      const lost = (e: Evidence | null) => touch(e, lose) && !touch(e, win);
      for (const r of [...b.requirements]) {
        if (!r.evidence || isTarget(r.id)) continue;
        if (lost(r.evidence)) { b.requirements = b.requirements.filter((x) => x.id !== r.id); effects.push(`“${bare(r.text)}” is removed, because the client chose the other side.`); }
        else if (r.status === "unclear" && touch(r.evidence, win) && !touch(r.evidence, lose)) settleLine(r, null, `The client chose this side: ${said}.`);
        else if (r.status === "unclear" && (touch(r.evidence, sides.a) || touch(r.evidence, sides.b))) { r.note = `The client answered ${said}. Reword this line to match.`; effects.push(`“${bare(r.text)}” needs rewording.`); }
      }
      for (const d of b.decisions) {
        if (d.status !== "unclear" || isTarget(d.id) || !(touch(d.evidence, sides.a) || touch(d.evidence, sides.b))) continue;
        if (TOPIC[d.id]?.test(c.summary)) Object.assign(d, { status: "confirmed", answer: words, evidence: p.evidence, note: "" });
        else if (!lost(d.evidence) && !stillUnclear(b, d.evidence!)) Object.assign(d, { status: "confirmed", answer: clean(d.evidence!.quote), note: "" });
        else continue;
        effects.push(`Key decision “${DECISION[d.id].label}” is settled.`);
      }
      if (lose) for (const d of b.deliverables) if (lost(d.evidence)) { d.flag = `The client chose the other side: ${said}. Is this still needed?`; effects.push(`Deliverable “${bare(d.text)}” needs a check.`); }
    }

    if (t.kind === "decision") {
      const d = b.decisions.find((x) => x.id === t.id)!;
      const old = d.evidence;
      const oldText = d.answer;
      if (p.kind === "change") was ||= oldText;
      // A maybe does not replace something firm. It only puts it in doubt.
      if (p.kind === "change" && !p.firm) { d.status = "unclear"; d.note = doubt; askAgain(d.id); continue; }
      Object.assign(d, { status, answer: p.firm ? (p.agrees ? p.text : withFigure(old, words)) : "", evidence: p.evidence, origin: "client", note: p.firm ? (p.agrees ? "The client agreed to this assumption." : "") : p.note });
      if (p.kind === "change") unsettle(old, `${oldText} ${old?.quote ?? ""}`);
      else if (p.firm) {
        for (const a of b.ambiguities) if (!a.answer.trim() && touch(a.evidence, old)) { answerPhrase(a); if (!isTarget(a.id)) effects.push(`“${a.phrase}” is explained.`); }
        for (const r of b.requirements) if (r.status === "unclear" && !isTarget(r.id) && sameWords(r.evidence, old)) settleLine(r, old, `Settled by the client: ${said}.`, DECISION[d.id].label);
      }
    }

    if (t.kind === "ambiguity" && p.firm) {
      const a = b.ambiguities.find((x) => x.id === t.id)!;
      answerPhrase(a);
      for (const r of b.requirements) if (r.status === "unclear" && !isTarget(r.id) && touch(r.evidence, a.evidence)) settleLine(r, a.evidence, `By “${a.phrase}” the client means ${said}.`);
      for (const d of b.decisions) if (d.status === "unclear" && !isTarget(d.id) && touch(d.evidence, a.evidence) && !stillUnclear(b, d.evidence!)) {
        Object.assign(d, { status: "confirmed", answer: words, evidence: p.evidence, note: "" });
        effects.push(`Key decision “${DECISION[d.id].label}” is settled.`);
      }
    }

    if (t.kind === "requirement") {
      const r = b.requirements.find((x) => x.id === t.id)!;
      const { evidence: old, text } = r;
      if (p.kind === "change" && !p.firm) { was ||= text; r.status = "unclear"; r.note = doubt; }
      else if (p.kind === "change") { was ||= text; replaceLine(r); unsettle(old, `${text} ${old?.quote ?? ""}`); }
      else if (p.firm && isNegative(words) !== isNegative(text)) { was ||= text; replaceLine(r); }
      else if (p.firm) { r.status = "confirmed"; r.note = `The client confirmed this: ${said}.`; }
    }

    if (t.kind === "question" && p.firm) b.questions.find((q) => q.id === t.id)!.answer = words;
  }

  if (p.kind === "new") b.requirements.push({ id: newId("req"), text: p.text, category: p.category, status, evidence: p.evidence, note: p.firm ? "New in the client’s reply." : p.note, origin: "client" });

  for (const i of p.impacts) {
    const d = b.deliverables.find((x) => x.id === i.id);
    // Already marked by our own word search, so one line about it is enough.
    if (d && effects.has(`Deliverable “${bare(d.text)}” needs a check.`)) continue;
    if (d && !d.flag) d.flag = `May be affected by ${said}. ${i.reason}`;
    effects.push(`Check “${bare(i.label)}”: ${i.reason}`);
  }

  const reply = p.evidence.msg ?? "";
  b.history.push({ id: newId("log"), at: new Date().toISOString(), reply, kind: p.kind, label: p.kind === "new" ? "New request" : label, before: was, after: p.agrees ? p.text : p.kind === "new" ? p.text : words, evidence: p.evidence, effects: [...found] });
  b.replies = b.replies.map((r) => (r.id === reply ? { ...r, proposals: r.proposals.map((x) => (x.id === p.id ? { ...x, state: "accepted" as const } : x)) } : r));
  // The old message has been sent, so the next one starts from the new state of the brief.
  b.message = null;
  return { brief: b, effects: [...found] };
}

/** An uncertain answer can be saved as Unclear only where the brief has a place for it. */
export const canSave = (p: Proposal) => p.firm || p.kind !== "answer" || (!p.agrees && p.targets.some((t) => t.kind === "decision"));
