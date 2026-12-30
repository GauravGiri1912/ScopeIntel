/** Turns an untrusted reading into a checked brief. The same path is used for AI and Basic mode. */
import { findConflicts } from "./conflicts";
import { usualAssumptions } from "./assumptions";
import { DECISIONS, TECHNICAL, VAGUE_MATTERS, type DecisionId } from "./decisions";
import { categorise } from "./fit";
import { evidenceAt, runGate } from "./gate";
import { findVague, questionFor, INSTRUCTION_LIKE } from "./lexicon";
import { rankQuestions } from "./questions";
import { plainChecks } from "./situations";
import type { Ambiguity, Brief, Caught, Check, Contradiction, DecisionState, Deliverable, Evidence, Reading, Requirement } from "./schema";
import { locate, overlaps, sentenceAt, sentences, slice, type Span } from "./text";

let counter = 0;
/** Unique inside one project. */
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const touches = (e: Evidence | null, spans: Span[]) => !!e && spans.some((s) => overlaps(e, s));

export function assembleBrief(source: string, reading: Reading, meta: { engine: Brief["engine"]; model: string }, situations?: Omit<Check, "id">[]): Brief {
  const caught: Caught[] = [];

  /* Contradictions first, because they lower everything they touch. */
  const contradictions: (Contradiction & { question: string })[] = [];
  const addConflict = (summary: string, a: Span, b: Span, question: string) => {
    if (overlaps(a, b)) return;
    const same = contradictions.some((c) => (overlaps(c.a, a) && overlaps(c.b, b)) || (overlaps(c.a, b) && overlaps(c.b, a)));
    if (!same) contradictions.push({ id: newId("con"), summary: clean(summary), a: evidenceAt(source, a), b: evidenceAt(source, b), resolution: "", resolvedBy: null, question: clean(question) });
  };
  for (const c of findConflicts(source)) addConflict(c.summary, c.a, c.b, c.question);
  for (const c of reading.contradictions) {
    const a = locate(source, c.quoteA);
    const b = locate(source, c.quoteB);
    if (a && b) addConflict(c.summary, a, b, c.question);
    else caught.push({ check: "found", claim: clean(c.summary), result: "Dropped. A contradiction needs two real quotes." });
  }
  // A clash on a short detail such as a date affects the whole sentence that contains it.
  const conflictSpans = contradictions.flatMap((c) => [c.a, c.b]).map((s) => (s.end - s.start < 25 ? sentenceAt(source, s) : s));

  /* Requirements */
  const requirements: Requirement[] = [];
  const suggestions = reading.suggestions.filter((s) => s.text.trim()).map((s) => ({ id: newId("sug"), text: clean(s.text), reason: clean(s.reason) }));
  for (const r of reading.requirements) {
    if (!r.text.trim()) continue;
    const g = runGate(r, source);
    if (g.status === "rejected") {
      caught.push({ check: "found", claim: clean(r.text), result: "Not shown as a requirement. Its quote is not in the message." });
      continue;
    }
    let { status, note } = g;
    let check = g.check;
    if (status === "confirmed" && touches(g.evidence, conflictSpans)) {
      status = "unclear"; check = "conflict"; note = "Another part of the message says something different.";
    }
    const text = cap(clean(g.text));
    if (requirements.some((x) => x.text.toLowerCase() === text.toLowerCase() && x.evidence?.start === g.evidence?.start)) continue;
    requirements.push({ id: newId("req"), text, category: categorise(text, g.evidence?.quote ?? "", r.category), status, evidence: g.evidence, note, origin: "client" });
    if (check) caught.push({ check, claim: clean(r.text), result: status === "unclear" ? `Lowered to Unclear. ${note}` : note });
  }

  /* Ambiguities: the fixed word list finds them, the AI explains them better when it can. */
  const ambiguities: (Ambiguity & { question: string })[] = [];
  for (const a of reading.ambiguities) {
    const span = locate(source, a.phrase);
    if (!span) { caught.push({ check: "found", claim: `Vague phrase “${clean(a.phrase)}”`, result: "Dropped. The phrase is not in the message." }); continue; }
    if (ambiguities.some((x) => x.evidence && overlaps(x.evidence, span))) continue;
    ambiguities.push({
      id: newId("amb"), phrase: slice(source, span), explanation: clean(a.explanation), why: clean(a.why), question: clean(a.question),
      meanings: a.meanings.map(clean).filter(Boolean).slice(0, 4), evidence: evidenceAt(source, span), origin: "client", answer: "", answeredBy: null,
    });
  }
  for (const s of sentences(source)) {
    const text = slice(source, s);
    if (INSTRUCTION_LIKE.test(text)) continue;
    for (const { term, span } of findVague(text)) {
      const abs = { start: s.start + span.start, end: s.start + span.end };
      if (ambiguities.some((x) => x.evidence && overlaps(x.evidence, abs))) continue;
      if (ambiguities.some((x) => x.phrase.toLowerCase() === slice(source, abs).toLowerCase())) continue;
      ambiguities.push({
        id: newId("amb"), phrase: slice(source, abs), explanation: term.explanation, why: term.why, question: questionFor(term, source, abs),
        meanings: term.meanings, evidence: evidenceAt(source, abs), origin: "client", answer: "", answeredBy: null,
      });
    }
  }
  ambiguities.sort((a, b) => (a.evidence?.start ?? 0) - (b.evidence?.start ?? 0));

  /* Decisions: the list is ours, the reader only says where each one is answered. */
  const custom = new Map<DecisionId, string>();
  const decisions: DecisionState[] = DECISIONS.map((d) => {
    const r = reading.decisions.find((x) => x.id === d.id);
    const base: DecisionState = { id: d.id, status: "missing", answer: "", evidence: null, note: "", origin: "client" };
    if (r?.question.trim()) custom.set(d.id, clean(r.question));
    if (!r || r.state === "absent") return !r && !d.always ? { ...base, status: "not_needed" } : base;
    if (r.state === "not_needed") return d.always ? base : { ...base, status: "not_needed", note: clean(r.reason) };

    const g = runGate({ text: r.quote, quote: r.quote }, source);
    if (g.status === "rejected" || !g.evidence) {
      caught.push({ check: "found", claim: `${d.label}: “${clean(r.quote)}”`, result: "Set to Missing. The quote is not in the message." });
      return base;
    }
    // An AI often says a technical point is "mentioned" when the words are about something else.
    if (TECHNICAL.has(d.id) && r.state === "unclear" && !d.keywords.test(slice(source, sentenceAt(source, g.evidence)))) return base;
    if (touches(g.evidence, conflictSpans)) return { ...base, status: "unclear", evidence: g.evidence, note: "Two parts of the message disagree." };
    // "An app" can be a phone app or a website, so it does not decide the platform while that question is open.
    if (d.id === "platform" && r.state === "stated" && ambiguities.some((a) => /^(?:an? )?(?:mobile )?app$/i.test(a.phrase.trim()) && a.evidence && overlaps(a.evidence, g.evidence!))) return { ...base, status: "unclear", evidence: g.evidence, note: "“App” can mean a phone app or a website." };
    const lowered = g.status === "unclear" && (g.check !== "vague" || VAGUE_MATTERS.has(d.id));
    if (lowered || r.state === "unclear") {
      if (r.state === "stated") caught.push({ check: g.check ?? "vague", claim: `${d.label} is settled`, result: `Lowered to Unclear. ${g.note}` });
      return { ...base, status: "unclear", evidence: g.evidence, note: (lowered && g.note) || clean(r.reason) };
    }
    return { ...base, status: "confirmed", answer: clean(g.evidence.quote), evidence: g.evidence };
  });

  // "ASAP" needs no question of its own when the client also gave a firm date.
  if (decisions.some((d) => d.id === "deadline" && d.status === "confirmed" && /\d/.test(d.answer))) {
    for (let i = ambiguities.length - 1; i >= 0; i--) if (/^(?:asap|as soon as possible|soon|quickly|urgent(?:ly)?|fast)$/i.test(ambiguities[i].phrase.trim())) ambiguities.splice(i, 1);
  }

  /* Deliverables */
  const deliverables: Deliverable[] = [];
  for (const x of reading.deliverables) {
    if (!x.text.trim()) continue;
    const g = x.quote.trim() ? runGate(x, source) : null;
    // Unlike a requirement, a reworded deliverable makes no sense as a quote, so it becomes a suggestion.
    const requested = !!g && g.status !== "rejected" && !g.reworded;
    if (g?.status === "rejected") caught.push({ check: "found", claim: clean(x.text), result: "Marked as suggested, because its quote is not in the message." });
    const text = cap(clean(requested ? g.text : x.text));
    if (deliverables.some((y) => y.text.toLowerCase() === text.toLowerCase())) continue;
    deliverables.push({ id: newId("del"), text, category: x.category, priority: x.priority, basis: requested ? "requested" : "suggested", evidence: requested ? g.evidence : null, done: false, flag: "" });
  }
  deliverables.sort((a, b) => Number(b.basis === "requested") - Number(a.basis === "requested"));

  /* Sentences nobody used */
  const used: Span[] = [
    ...requirements.map((r) => r.evidence), ...ambiguities.map((a) => a.evidence),
    ...decisions.map((d) => d.evidence), ...deliverables.map((d) => d.evidence), ...conflictSpans,
  ].filter((e): e is Evidence => !!e);
  const unused = sentences(source)
    .filter((s) => !used.some((u) => overlaps(sentenceAt(source, u), s)))
    .filter((s) => slice(source, s).split(/\s+/).length > 2)
    .map((s) => evidenceAt(source, s));

  const checks: Check[] = (situations ?? plainChecks(source)).map((c, i) => ({ ...c, id: `s${i + 1}` }));
  const now = new Date().toISOString();
  const strip = <T extends { question: string }>(x: T) => { const { question: _q, ...rest } = x; void _q; return rest as Omit<T, "question">; };
  return {
    version: 2, id: crypto.randomUUID(), title: clean(reading.title).slice(0, 80) || "Untitled brief", createdAt: now, updatedAt: now,
    engine: meta.engine, model: meta.model, source,
    requirements, ambiguities: ambiguities.map(strip), decisions, contradictions: contradictions.map(strip), deliverables,
    questions: rankQuestions({ contradictions, ambiguities, decisions, custom, checks }),
    suggestions, caught, unused, assumptions: usualAssumptions(decisions), checks, checkSource: situations ? "ai" : "plain", runs: [],
    from: "", share: null, message: null, sent: "", replies: [], history: [], versions: [], requests: [], log: [], steps: [], chat: null, sample: null,
  };
}
