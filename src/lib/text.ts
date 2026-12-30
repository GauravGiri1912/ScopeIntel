/** Text helpers. Everything here works on the client's original string and never changes it. */

export interface Span {
  start: number;
  end: number;
}

const FOLD: Record<string, string> = {
  "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
  "\u2013": "-", "\u2014": "-", "\u00a0": " ",
};

/** Folds case, curly punctuation and whitespace, remembering where each character came from. */
function fold(input: string): { text: string; map: number[] } {
  let text = "";
  const map: number[] = [];
  let lastWasSpace = true;
  for (let i = 0; i < input.length; i++) {
    let ch = FOLD[input[i]] ?? input[i];
    if (/\s/.test(ch)) {
      if (lastWasSpace) continue;
      ch = " ";
      lastWasSpace = true;
    } else {
      lastWasSpace = false;
      const lower = ch.toLowerCase();
      if (lower.length === 1) ch = lower;
    }
    text += ch;
    map.push(i);
  }
  return { text, map };
}

/** Hindi vowel signs are marks (M), and they belong to their word. */
const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{M}\p{N}]/u.test(ch);

/** Finds a quote in the source. Tolerates case, spacing and curly quotes, but no changed words. */
export function locate(source: string, quote: string, from = 0): Span | null {
  const needle = fold(quote.trim().replace(/^["'\u201c\u2018.\u2026\s]+|["'\u201d\u2019\u2026\s]+$/g, "")).text.trim();
  if (needle.length < 2) return null;
  const hay = fold(source);
  let at = hay.text.indexOf(needle, from ? Math.max(0, hay.map.findIndex((i) => i >= from)) : 0);
  while (at !== -1) {
    const last = at + needle.length - 1;
    const startsClean = !isWordChar(needle[0]) || !isWordChar(hay.text[at - 1]);
    const endsClean = !isWordChar(needle[needle.length - 1]) || !isWordChar(hay.text[last + 1]);
    if (startsClean && endsClean) return { start: hay.map[at], end: hay.map[last] + 1 };
    at = hay.text.indexOf(needle, at + 1);
  }
  return null;
}

export const slice = (source: string, s: Span) => source.slice(s.start, s.end);
export const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

function trimSpan(source: string, span: Span): Span {
  let { start, end } = span;
  while (start < end && /[\s\-\u2022*]/.test(source[start])) start++;
  while (end > start && /\s/.test(source[end - 1])) end--;
  return { start, end };
}

/** Splits text into sentences, treating each line as at least one sentence. */
export function sentences(source: string): Span[] {
  const out: Span[] = [];
  let start = 0;
  const push = (end: number) => {
    const s = trimSpan(source, { start, end });
    if (s.end > s.start && /[\p{L}\p{N}]/u.test(slice(source, s))) out.push(s);
    start = end;
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === "\n") push(i + 1);
    else if (/[.!?\u0964]/.test(ch) && (i + 1 >= source.length || /\s/.test(source[i + 1]))) {
      if (ch === "." && /\b(?:e\.g|i\.e|etc|approx|rs|no|mr|mrs|dr)$/i.test(source.slice(Math.max(0, i - 7), i))) continue;
      push(i + 1);
    }
  }
  push(source.length);
  return out;
}

export function sentenceAt(source: string, span: Span): Span {
  const hit = sentences(source).filter((s) => overlaps(s, span));
  return hit.length ? { start: hit[0].start, end: hit[hit.length - 1].end } : span;
}

/** The smaller unit inside a sentence, so a "maybe" in one half does not weaken the other half. */
export function clauses(source: string, sentence: Span): Span[] {
  const text = slice(source, sentence);
  const out: Span[] = [];
  let from = 0;
  const breaker = /[;()]|,(?!\d)|\s(?:but|however|although|though)\s|\s-\s|\u2014/gi;
  for (const m of text.matchAll(breaker)) {
    out.push(trimSpan(source, { start: sentence.start + from, end: sentence.start + m.index }));
    from = m.index + m[0].length;
  }
  out.push(trimSpan(source, { start: sentence.start + from, end: sentence.end }));
  return out.filter((c) => c.end > c.start);
}

export function clauseAt(source: string, span: Span): Span {
  const hit = clauses(source, sentenceAt(source, span)).filter((c) => overlaps(c, span));
  return hit.length
    ? { start: Math.min(span.start, hit[0].start), end: Math.max(span.end, hit[hit.length - 1].end) }
    : span;
}

const NUMBER_WORDS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6",
  seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12",
};

export const toNumber = (word: string): number =>
  Number(NUMBER_WORDS[word.toLowerCase()] ?? word.replace(/,/g, ""));

/** Rough word stems, good enough to compare "ordering cakes" with "order cakes". */
export function stems(text: string): string[] {
  return fold(text)
    .text.split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => NUMBER_WORDS[w] ?? w)
    .map((w) => (w.length > 4 ? w.replace(/(?:ings?|ers?|ed|es|s|ly)$/, "") : w.length === 4 ? w.replace(/s$/, "") : w));
}
