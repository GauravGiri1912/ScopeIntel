/**
 * The Proof Gate. Ordinary code that decides whether an AI claim may be shown as the
 * client's own requirement. It can lower a claim or replace it with the client's exact
 * words. It can never raise one.
 */
import { monthsIn } from "./conflicts";
import { findHedge, findVague, INSTRUCTION_LIKE, isNegative, SCOPE_GROUPS } from "./lexicon";
import type { CheckId, Evidence } from "./schema";
import { clauseAt, locate, sentenceAt, slice, stems, type Span } from "./text";

export interface GateResult {
  status: "confirmed" | "unclear" | "rejected";
  text: string;
  evidence: Evidence | null;
  /** The check that lowered or rewrote the claim. */
  check: CheckId | null;
  note: string;
  reworded: boolean;
}

export const evidenceAt = (source: string, s: Span): Evidence => ({ quote: slice(source, s), start: s.start, end: s.end });

const STOP = new Set("a an the of to in on at for and or with is are be it its this that they them we our you your i my as by from will should must need want have has can able please would like so all also any".split(" "));
const MONTH = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi;

/** Names something in the claim that the client's sentence does not contain, or null. */
export function findAddition(claim: string, context: string, source: string): string | null {
  const contextStems = new Set(stems(context));

  for (const s of stems(claim)) if (/^\d/.test(s) && !contextStems.has(s)) return s;

  const known = `${context.toLowerCase()} ${monthsIn(context).join(" ")}`;
  for (const m of claim.matchAll(MONTH)) {
    // "may" is usually the verb, so only a capital counts as the month.
    if (m[0] === "may") continue;
    if (!known.includes(m[0].slice(0, 3).toLowerCase())) return m[0];
  }

  for (const g of SCOPE_GROUPS) {
    const hit = claim.match(g.is);
    if (hit && !g.is.test(context)) return hit[0];
  }

  // A name inside the sentence that the client never wrote anywhere.
  const all = source.toLowerCase();
  for (const m of claim.matchAll(/(?<=[a-z,] )([A-Z][A-Za-z0-9]{2,})/g)) if (!all.includes(m[1].toLowerCase())) return m[1];

  // Too little in common with the sentence it cites.
  const words = [...new Set(stems(claim))].filter((w) => !STOP.has(w));
  const shared = words.filter((w) => [...contextStems].some((c) => c === w || (w.length > 3 && c.length > 3 && (c.startsWith(w) || w.startsWith(c)))));
  if (words.length >= 3 && shared.length / words.length < 0.25) return words.filter((w) => !shared.includes(w)).slice(0, 2).join(", ");
  return null;
}

/** The word before a figure that makes it an estimate, when the claim repeats the figure without any such word. */
export function droppedEstimate(claim: string, sentence: string): string | null {
  const figures = (t: string) => (t.match(/\d[\d,.]*/g) ?? []).map((f) => f.replace(/\D/g, ""));
  for (const { span } of findVague(sentence)) {
    const near = sentence.slice(span.end).match(/^\s*(?:[$€£₹]|rs\.?|inr|usd)?\s*(\d[\d,.]*)/i);
    if (near && figures(claim).includes(near[1].replace(/\D/g, "")) && !findVague(claim).some((v) => /\d/.test(claim.slice(v.span.end, v.span.end + 8)))) return sentence.slice(span.start, span.end);
  }
  return null;
}

export function runGate(claim: { text: string; quote: string }, source: string, from = 0): GateResult {
  const text = claim.text.trim();

  // 1. Found: the quote must be in the client's message.
  const found = locate(source, claim.quote, from);
  if (!found) {
    return { status: "rejected", text, evidence: null, check: "found", note: "The quoted words are not in the message.", reworded: false };
  }
  const sentence = sentenceAt(source, found);
  const sentenceText = slice(source, sentence);

  if (INSTRUCTION_LIKE.test(sentenceText)) {
    return {
      status: "unclear", text: slice(source, found), evidence: evidenceAt(source, found), check: "instruction",
      note: "This sentence looks like an instruction to the tool, not a project detail. Check it with the client.", reworded: false,
    };
  }

  let span: Span = found;
  let out = text;
  let check: CheckId | null = null;
  let note = "";
  let reworded = false;

  // 2. Nothing added: fall back to the client's exact words when the rewrite brings something new.
  const addition = findAddition(text, sentenceText, source);
  const clause = clauseAt(source, found);
  if (addition) {
    out = slice(source, found);
    check = "added";
    note = /[\u0900-\u097f]/.test(sentenceText) ? "Our code cannot compare an English wording with Hindi, so the client's own words are shown." : `The AI's wording added “${addition}”, so the client's own words are shown.`;
    reworded = true;
  }
  if (isNegative(slice(source, clause)) !== isNegative(out)) {
    span = clause;
    out = slice(source, clause);
    if (!reworded) note = "The AI's wording lost a “no” or “not”, so the client's own words are shown.";
    check = "added";
    reworded = true;
  }
  const evidence = evidenceAt(source, span);

  // 3. Firm: a maybe is not a yes.
  const hedge = findHedge(slice(source, clause), sentenceText);
  if (hedge) {
    return {
      status: "unclear", text: out, evidence, check: "firm", reworded,
      note: hedge === "?" ? "The client asked this as a question." : `“${hedge}” makes this uncertain.`,
    };
  }

  // An estimate stays an estimate: "around ₹60,000" may not turn into "₹60,000".
  const lost = droppedEstimate(out, sentenceText);
  if (lost) {
    return { status: "unclear", text: slice(source, clause), evidence: evidenceAt(source, clause), check: "vague", reworded: true, note: `The AI's wording lost “${lost}”, so the client's own words are shown.` };
  }

  // 4. Not vague: a word with several meanings cannot be confirmed.
  const vague = findVague(out, sentenceText)[0];
  if (vague) {
    const word = out.slice(vague.span.start, vague.span.end);
    return { status: "unclear", text: out, evidence, check: "vague", reworded, note: `“${word}” can mean different things.` };
  }

  // 5. No conflict is checked across the whole brief, in assemble.ts.
  return { status: "confirmed", text: out, evidence, check, note, reworded };
}
