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
/** The same words in Hindi. Without them, a clear Hindi answer would look like no answer. */
const NEEDS_HI: Partial<Record<DecisionId, RegExp>> = {
  budget: /[०-९]|बजट|रुप[एय]|लाख|हज\u093c?ार|करोड|सीमा|ज\u093c?्यादा|अधिकतम|तय|पक्क/u,
  deadline: /[०-९]|जनवरी|फ\u093c?रवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर|हफ\u093c?्त|महीन|साल|दिन|तारीख|पहले|तक|जल्दी|दि?ी?वाली|होली|ईद|कल|शादी|तय|पक्क/u,
  payment: /ऑनलाइन|नकद|कैश|कार्ड|भुगतान|दुकान|डिलीवरी|दोनों|मुफ\u093c?्त|बैंक|एडवांस|यूपीआई|कोई नहीं/u,
};
/** Topics that are easy to recognise. When an answer is clearly about one of these, it may belong to another question. */
const TOPICS: { id: DecisionId; name: string; words: RegExp }[] = [
  { id: "style", name: "the look", words: /\b(?:colou?rs?|logo|fonts?|theme|cosy|cozy|minimal\w*|elegant)\b/i },
  { id: "payment", name: "payment", words: /\b(?:cash|upi|credit card|debit card|razorpay|stripe|paypal|net ?banking)\b/i },
  { id: "budget", name: "money", words: /[$€£₹]\s?\d|\b\d[\d,]*\s?(?:rupees|dollars|lakhs?|thousand|k)\b/i },
];
/** These take almost any answer, so another topic in them means nothing. */
const OPEN_ENDED = new Set<DecisionId>(["features", "done", "integrations", "security", "pages"]);
const SMALL = new Set(stems("have with this that will should them your need want does already from what which"));

/** Says why these words do not answer this decision, or "" when nothing speaks against them. */
export function offTopic(id: DecisionId, words: string): string {
  const need = NEEDS[id];
  const other = OPEN_ENDED.has(id) ? undefined : TOPICS.find((t) => t.id !== id && t.words.test(words));
  if (need) return need.words.test(words) || NEEDS_HI[id]?.test(words.normalize("NFC")) ? "" : `${need.missing}${other ? ` It sounds like an answer about ${other.name}.` : ""}`;
  if (!other || DECISION[id].keywords.test(words)) return "";
  const asked = new Set(stems(DECISION[id].question).filter((s) => s.length > 3 && !SMALL.has(s)));
  return stems(words).some((s) => asked.has(s)) ? "" : `This sounds like an answer about ${other.name}, not about this question.`;
}

const LATER = [
  // "Let me ask my partner", "will confirm". The verb follows at once, so "We will write it and you check it" is an answer.
  /^(?:(?:i|we)(?:['’]ll| will| would| need to| have to| must)|will|need to|have to|must|let me|let us|let['’]s|can (?:we|i)|could we)\s+(?:just |first |have to |need to )?(?:ask|check|confirm|decide|discuss|talk|think|see|tell you|let you know|get back|come back|revert|call you)\b(?!.*\b(?:every|each|daily|weekly|monthly)\b)/i,
  /^(?:it )?(?:all )?depends\b/i,
  /^(?:(?:i|we) (?:have )?)?(?:no idea|no clue|not sure|unsure|don['’]?t know|do not know|hmm+|umm*|tbd|tbc|later|skip|pass|next(?: question)?(?: please)?|call me|ask me later|to be (?:decided|confirmed))(?: (?:yet|now|later|please|about (?:this|that|it)))*$/i,
  /\b(?:pata nahi|pata nahin|maloom nahi|baad mein?|baad me|dekhte hain|soch ke|sochna hai|puch ?ke|puchna hai)\b/i,
  /(?:पता|मालूम) नहीं|देखते हैं|सोच ?कर|सोचना है|पूछ ?कर|पूछना (?:है|होगा|पड\u093c?ेगा)|^(?:अभी )?बाद में$|बाद में (?:बता|देख|सोच|तय)|^अभी तय नहीं/u,
  /^(?:what|which|how|kya|kaun)\b.*\b(?:suggest|recommend|think|advise|better|best)\b/i,
];
const YOURS = /^(?:you (?:can )?(?:decide|choose|pick|suggest|tell me|tell us)|up to you|as you (?:like|think|wish|prefer|say)|your (?:choice|call|wish)|whatever(?: is (?:normal|usual|best|fine|easy|easiest)| you .*)?|no preference|anything(?: is fine| works)?|(?:aap|tum) (?:decide|dekh lo|bata|batao|hi).*|jo (?:aap|theek|thik|sahi).*)$/i;
const YOURS_HI = /^(?:आप|तुम) (?:ही |लोग )?(?:तय|देख|बता|चुन|सुझा).*$|^जो (?:आप|सही|ठीक|अच्छा).*$/u;
/** Says why these words put the question off, or "" when they answer something. `id` is the decision, when there is one. */
export function putOff(words: string, id?: DecisionId): string {
  const w = words.replace(/\s+/g, " ").trim().replace(/[.!,…।]+$/, "").normalize("NFC");
  if (YOURS.test(w) || YOURS_HI.test(w)) return "The client leaves this to you. Write what you choose, so they can still say no.";
  // For "Who approves the work", deciding and checking is the answer.
  if (id === "approver" && /^(?:i|we)\b.{0,6}\b(?:decide|check|confirm|see)\b/i.test(w)) return "";
  return LATER.some((r) => r.test(w)) ? "The client puts this off. It is not an answer yet." : "";
}
/** "Yes" answers a yes or no question. It does not say which of two ways the client wants. */
export const bareYes = (words: string, question: string) =>
  /^(?:yes|yeah|yep|ok|okay|sure|fine|haan?|ji|right|हाँ|हां|जी|जी हाँ|ठीक है|ठीक)[.! ।]*$/i.test(words.trim()) && (!/(?:^|[.!?,“”"]\s*)(?:and |but )?(?:do|does|is|are|can|could|will|would|should|have|has|must|may)\b/i.test(question) || /,? or\b/i.test(question)) ? "A yes alone does not say which one." : "";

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
