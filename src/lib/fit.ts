/** Plain-code checks on meaning: is this answer about the question, and is this line something to build? */
import { DECISION, type DecisionId } from "./decisions";
import { stems } from "./text";
import type { Requirement } from "./schema";

/** Three decisions can be recognised by their words, so an answer without any of them cannot settle them. */
const NEEDS: Partial<Record<DecisionId, { words: RegExp; missing: string }>> = {
  budget: {
    words: /\d|[$€£₹]|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|budget|cost\w*|pric\w+|spend\w*|afford\w*|cheap\w*|low\w*|high\w*|rupees?|dollars?|lakhs?|lacs?|crores?|thousand|hundred|hazaa?r|fixed|firm|limit\w*|max\w*|min\w*|most|least|ceiling|flexible|room|range|guess|hourly|quote|whatever)\b/i,
    missing: "This does not name an amount or a limit.",
  },
  deadline: {
    words: /\d|\b(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\b|\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tomorrow|weeks?|months?|years?|days?|season|before|after|by|until|end of|start of|soon|asap|urgent\w*|rush|hurry|quick\w*|deadline|dates?|fixed|flexible|any ?time|whenever|launch|opening|diwali|holi|eid|christmas|navratri|summer|winter|monsoon|spring|autumn|festival|wedding|kal|jaldi|abhi|mahin[ae]|haft[ae])\b/i,
    missing: "This does not name a date or say how fixed it is.",
  },
  payment: {
    words: /\b(?:pay\w*|online|offline|cash|cards?|upi|gpay|phonepe|paytm|razorpay|stripe|cod|bank\w*|transfer|invoice|wallet|emi|advance|deposit|in person|counter|reception|desk|shop|store|collection|delivery|pick ?up|both|either|free|nobody|none|nothing|no)\b/i,
    missing: "This does not say how people pay.",
  },
};
/** Topics that are easy to recognise. When an answer is clearly about one of these, it may belong to another question. */
const TOPICS: { id: DecisionId; name: string; words: RegExp }[] = [
  { id: "style", name: "the look", words: /\b(?:colou?rs?|logo|fonts?|theme|cosy|cozy|minimal\w*|elegant)\b/i },
  { id: "payment", name: "payment", words: /\b(?:cash|upi|credit card|debit card|razorpay|stripe|paypal|net ?banking)\b/i },
  { id: "budget", name: "money", words: /[$€£₹]\s?\d|\b\d[\d,]*\s?(?:rupees|dollars|lakhs?|thousand|k)\b/i },
];
/** These take almost any answer, so another topic in them means nothing. */
const OPEN_ENDED = new Set<DecisionId>(["features", "done", "users", "integrations", "performance", "security", "pages"]);
const SMALL = new Set(stems("have with this that will should them your need want does already from what which"));

/** Says why these words do not answer this decision, or "" when nothing speaks against them. */
export function offTopic(id: DecisionId, words: string): string {
  const need = NEEDS[id];
  const other = OPEN_ENDED.has(id) ? undefined : TOPICS.find((t) => t.id !== id && t.words.test(words));
  if (need) return need.words.test(words) ? "" : `${need.missing}${other ? ` It sounds like an answer about ${other.name}.` : ""}`;
  if (!other || DECISION[id].keywords.test(words)) return "";
  const asked = new Set(stems(DECISION[id].question).filter((s) => s.length > 3 && !SMALL.has(s)));
  return stems(words).some((s) => asked.has(s)) ? "" : `This sounds like an answer about ${other.name}, not about this question.`;
}

/** The decision a vague phrase is about, when the phrase itself says so: "around ₹60,000" is about the budget. */
export const topicOf = (phrase: string): DecisionId | null =>
  /[$€£₹]\s?\d|\bbudget\b/i.test(phrase) ? "budget" : /\b(?:soon|asap|deadline)\b/i.test(phrase) ? "deadline" : null;

const PRODUCT = /\b(?:can|could|able to|shows?|display\w*|filter\w*|pages?|lists?|sees?|sort\w*|exports?|imports?|includes?|has an?|uses?|buttons?|calendar|track\w*|send\w*|email\w*)\b/i;
const MONEY_LIMIT = /^(?:the |our |my |total |maximum )*budget\b|\bbudget (?:is|of|must|should|cannot|can't|limit)\b/i;
const DATE_LIMIT = /\b(?:opening|launch\w*|deadline|go(?:es)? live|be live|ready|delivered|finished|completed?)\b/i;
const WHEN = /\b(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\b|\b(?:before|by|within|until) (?:the )?(?:\d|end|next|our|diwali|christmas|holi|eid)|\bmoved to\b/i;
const ABOUT_CLIENT = /^(?:the )?(?:client|owner|customer’s business|business|company|shop|clinic|we|i)\b(?:(?! can\b| should\b| must\b).){0,12}\b(?:owns?|runs?|operates?|sells?|is|are|has been)\b/i;

/** A budget, a date or a fact about the client is not work to build, even when the AI files it under features. */
export function categorise(text: string, quote: string, category: Requirement["category"]): Requirement["category"] {
  if (category !== "functional" && category !== "non_functional") return category;
  if (PRODUCT.test(text)) return category;
  if (MONEY_LIMIT.test(text)) return "constraint";
  if (DATE_LIMIT.test(text) && WHEN.test(`${text} ${quote}`)) return "constraint";
  if (ABOUT_CLIENT.test(text)) return "stakeholder";
  return category;
}
