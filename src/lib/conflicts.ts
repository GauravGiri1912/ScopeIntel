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
/** Hindi months, in the order of the year. \\b does not know Hindi letters, so the edges are written out. */
const MONTHS_HI = ["जनवरी", "फ\u093c?रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर|सितम्बर", "अक्टूबर|अक्तूबर", "नवंबर|नवम्बर", "दिसंबर|दिसम्बर"];
const KEYS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE_HI = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])([\\d०-९]{1,2}) ?(${MONTHS_HI.join("|")})(?![\\p{L}\\p{M}])`, "gu");
const DEADLINE_CONTEXT = /\b(?:deadline|due|launch|live|ready|deliver\w*|finish\w*|complete\w*|before|by|need it)\b|तक|पहले|तैयार|लॉन्च|डिलीवर/i;
/** In a reply, a moved opening is news about the date. In a first message it can be a second milestone. */
const MOVED = /\b(?:opening|opens?|moved|shift\w*|postpone\w*|delay\w*|khule?g[ai])\b|खुल|उद्घाटन|शुरू|टल|बदल/i;
const AMOUNT = /(?:[$€£₹]|\brs\.?|\binr|\busd)\s?(\d[\d,]*(?:\.\d+)?)\s?(k|lakhs?|thousand)?|\b(\d[\d,]*)\s?(k|lakhs?|thousand)?\s?(?:rupees|dollars|euros|pounds|usd|inr)\b/gi;
const AMOUNT_HI = /([\d०-९][\d०-९,]*) ?(हज\u093c?ार|लाख)? ?रुप[एय]/gu;
const digits = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));

type Found = { key: string; start: number; end: number };
const found = (m: RegExpMatchArray, key: string): Found => ({ key, start: m.index!, end: m.index! + m[0].length });
/** Positions stay those of the client's text, so a quote can be cut out at the same place. */
export const datesIn = (text: string): Found[] => [
  ...[...text.matchAll(DATE)].map((m) => found(m, `${Number(m[1] ?? m[4])} ${(m[2] ?? m[3]).slice(0, 3).toLowerCase()}`)),
  ...[...text.matchAll(DATE_HI)].map((m) => found(m, `${Number(digits(m[1]))} ${KEYS[MONTHS_HI.findIndex((x) => new RegExp(`^(?:${x})$`, "u").test(m[2]))]}`)),
].sort((a, b) => a.start - b.start);
/** The English months a Hindi text names, so a translated date is not taken for an added one. */
export const monthsIn = (text: string) => KEYS.filter((_, i) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${MONTHS_HI[i]})(?![\\p{L}\\p{M}])`, "u").test(text));
const amountsIn = (text: string): Found[] => [
  ...[...text.matchAll(AMOUNT)].map((m) => { const unit = (m[2] ?? m[4] ?? "").toLowerCase(); return found(m, String(toNumber(m[1] ?? m[3]) * (unit.startsWith("lakh") ? 100_000 : unit ? 1000 : 1))); }),
  ...[...text.matchAll(AMOUNT_HI)].map((m) => found(m, String(toNumber(digits(m[1])) * (m[2] === "लाख" ? 100_000 : m[2] ? 1000 : 1)))),
].sort((a, b) => a.start - b.start);
const NUM = "\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";

const at = (base: number, f: Found): Span => ({ start: base + f.start, end: base + f.end });

/** The dates and amounts in a text, in one comparable form. Used to find other lines that repeat a changed fact. */
export const facts = (text: string): Set<string> => new Set([...datesIn(text).map((d) => d.key), ...amountsIn(text).map((a) => `amount ${a.key}`)]);

/** Contradictions plain code can prove. The AI reader may add others, which must also cite two real quotes. */
export function findConflicts(source: string, /** Where a later reply starts. */ replyFrom = Infinity): Conflict[] {
  const out: Conflict[] = [];
  const sents = sentences(source);

  const dates: { key: string; span: Span }[] = [];
  const amounts: { key: string; span: Span }[] = [];
  for (const s of sents) {
    const text = slice(source, s);
    if (DEADLINE_CONTEXT.test(text) || (s.start >= replyFrom && MOVED.test(text))) dates.push(...datesIn(text).map((d) => ({ key: d.key, span: at(s.start, d) })));
    if (/\bbudget\b|\bspend\b|बजट|खर्च/i.test(text)) amounts.push(...amountsIn(text).map((a) => ({ key: a.key, span: at(s.start, a) })));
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
