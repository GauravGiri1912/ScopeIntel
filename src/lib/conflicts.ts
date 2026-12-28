import { isNegative, SCOPE_GROUPS } from "./lexicon";
import { clauses, sentences, slice, toNumber, type Span } from "./text";

export interface Conflict {
  summary: string;
  a: Span;
  b: Span;
  question: string;
}

const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const DATE = new RegExp(`\\b(?:(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTHS})|(${MONTHS}) (\\d{1,2})(?:st|nd|rd|th)?)\\b`, "gi");
const DEADLINE_CONTEXT = /\b(?:deadline|due|launch|live|ready|deliver\w*|finish\w*|complete\w*|before|by|need it)\b/i;
const AMOUNT = /(?:[$€£₹]|\brs\.?|\binr|\busd)\s?(\d[\d,]*(?:\.\d+)?)\s?(k|lakhs?|thousand)?|\b(\d[\d,]*)\s?(k|lakhs?|thousand)?\s?(?:rupees|dollars|euros|pounds|usd|inr)\b/gi;
const NUM = "\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";

const at = (base: number, m: RegExpMatchArray): Span => ({ start: base + m.index!, end: base + m.index! + m[0].length });

/** The dates and amounts in a text, in one comparable form. Used to find other lines that repeat a changed fact. */
export function facts(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.matchAll(DATE)) out.add(`${Number(m[1] ?? m[4])} ${(m[2] ?? m[3]).slice(0, 3).toLowerCase()}`);
  for (const m of text.matchAll(AMOUNT)) {
    const unit = (m[2] ?? m[4] ?? "").toLowerCase();
    out.add(`amount ${toNumber(m[1] ?? m[3]) * (unit.startsWith("lakh") ? 100_000 : unit ? 1000 : 1)}`);
  }
  return out;
}

/** Contradictions plain code can prove. The AI reader may add others, which must also cite two real quotes. */
export function findConflicts(source: string): Conflict[] {
  const out: Conflict[] = [];
  const sents = sentences(source);

  const dates: { key: string; span: Span }[] = [];
  const amounts: { key: number; span: Span }[] = [];
  for (const s of sents) {
    const text = slice(source, s);
    if (DEADLINE_CONTEXT.test(text)) {
      for (const m of text.matchAll(DATE)) dates.push({ key: `${Number(m[1] ?? m[4])}-${(m[2] ?? m[3]).slice(0, 3).toLowerCase()}`, span: at(s.start, m) });
    }
    if (/\bbudget\b|\bspend\b/i.test(text)) {
      for (const m of text.matchAll(AMOUNT)) {
        const unit = (m[2] ?? m[4] ?? "").toLowerCase();
        const scale = unit.startsWith("lakh") ? 100_000 : unit ? 1000 : 1;
        amounts.push({ key: toNumber(m[1] ?? m[3]) * scale, span: at(s.start, m) });
      }
    }
  }
  // Two dates in one sentence are usually a range or two milestones, so only compare across sentences.
  const sentenceOf = (span: Span) => sents.findIndex((s) => span.start >= s.start && span.end <= s.end);
  const firstClash = <T extends { key: unknown; span: Span }>(list: T[]) => {
    for (let i = 0; i < list.length; i++)
      for (let k = i + 1; k < list.length; k++)
        if (list[i].key !== list[k].key && sentenceOf(list[i].span) !== sentenceOf(list[k].span)) return [list[i].span, list[k].span] as const;
    return null;
  };
  const d = firstClash(dates);
  if (d) out.push({ summary: "Two different dates are given.", a: d[0], b: d[1], question: `You mention both “${slice(source, d[0])}” and “${slice(source, d[1])}”. Which date should we work to?` });
  const m = firstClash(amounts);
  if (m) out.push({ summary: "Two different budgets are given.", a: m[0], b: m[1], question: `You mention both ${slice(source, m[0])} and ${slice(source, m[1])}. Which is the budget for this work?` });

  const list = new RegExp(`\\b(${NUM})[- ]pages?\\b[^.:(\\n]{0,40}[:(]([^.)\\n]+)`, "i").exec(source);
  if (list) {
    const named = list[2].split(/,|\band\b|&/i).map((x) => x.trim()).filter(Boolean);
    const count = toNumber(list[1]);
    if (named.length > 1 && named.length !== count) {
      const headEnd = list.index + list[0].search(/pages?/i) + (/pages/i.test(list[0].slice(0, list[0].search(/[:(]/))) ? 5 : 4);
      const from = list.index + list[0].length - list[2].length;
      const lead = list[2].length - list[2].trimStart().length;
      out.push({
        summary: `The message says ${count} pages but names ${named.length}.`,
        a: { start: list.index, end: headEnd }, b: { start: from + lead, end: from + list[2].trimEnd().length },
        question: `You asked for ${count} pages but named ${named.length}. Which should we include?`,
      });
    }
  }

  const all = sents.flatMap((s) => clauses(source, s));
  const groups = SCOPE_GROUPS.map((g) =>
    g.name === "payments"
      ? { name: "online payment", is: /\b(?:online payments?|pay online|payment gateway|checkout|(?:pay|paid|payments?) (?:by|with|via) (?:card|upi)|card payments?)\b/i }
      : g,
  );
  for (const g of groups) {
    const hits = all.filter((c) => g.is.test(slice(source, c)));
    const no = hits.find((c) => isNegative(slice(source, c)));
    const yes = hits.find((c) => !isNegative(slice(source, c)));
    if (no && yes && g.name !== "hosting" && g.name !== "languages" && g.name !== "technology") {
      out.push({
        summary: `One part rules out ${g.name}, another asks for it.`, a: no, b: yes,
        question: `One line says “${slice(source, no).replace(/[.!]$/, "")}” and another says “${slice(source, yes).replace(/[.!]$/, "")}”. Which is right?`,
      });
    }
  }
  return out;
}
