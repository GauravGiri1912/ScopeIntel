import type { Span } from "./text";

/** Words that sound clear but mean different things to different people. */
export interface VagueTerm {
  pattern: RegExp;
  /** Not vague when the same sentence gives a measurable target. */
  measurable?: boolean;
  explanation: string;
  why: string;
  question: string;
  meanings: string[];
}

export const VAGUE_TERMS: VagueTerm[] = [
  {
    pattern: /\b(?:modern|contemporary|sleek|trendy|stylish)\b/i,
    explanation: "A matter of taste. It can mean plain and minimal, bold and colourful, or simply newer than the old one.",
    why: "Design is hard to redo once pages are built.",
    question: "Could you share two or three websites or apps whose look you like?",
    meanings: ["Clean and minimal", "Bold and colourful", "Like a specific brand"],
  },
  {
    pattern: /\b(?:simple|minimal|minimalist|basic|straightforward)\b/i,
    explanation: "Could describe the look, the number of features, or how easy it is to update.",
    why: "Each reading leads to a different amount of work.",
    question: "By “simple”, do you mean few pages, a plain look, or easy to update?",
    meanings: ["Few pages or features", "A plain look", "Easy to update"],
  },
  {
    pattern: /\b(?:user[- ]friendly|easy[- ]to[- ]use|intuitive|easy to navigate)\b/i,
    explanation: "Depends on who the users are and what they need to finish.",
    why: "Without a named user and task, nobody can test whether it is met.",
    question: "Who will use this most, and what should they be able to do without help?",
    meanings: ["Easy for first-time visitors", "Easy for your staff", "Works for older or less technical users"],
  },
  {
    pattern: /\b(?:fast|quick|snappy|high[- ]performance)\b/i,
    measurable: true,
    explanation: "No speed target is given, so there is nothing to test against.",
    why: "Speed targets change technical choices and cost.",
    question: "What should feel fast, and is there a limit such as pages opening within 3 seconds?",
    meanings: ["Pages open within about 3 seconds", "Quick to complete a task", "Delivered quickly"],
  },
  {
    pattern: /\b(?:secure|safe and secure|highly secure)\b/i,
    explanation: "Security covers many things, from a basic secure connection to formal compliance.",
    why: "Compliance or sensitive data can change the design and the price.",
    question: "What information needs protecting, and must you follow any specific rules?",
    meanings: ["Standard secure connection", "Protected customer accounts and data", "Formal compliance"],
  },
  {
    pattern: /\b(?:scalable|scale up|scales well|future[- ]proof|robust)\b/i,
    measurable: true,
    explanation: "No size is given for today or for the future.",
    why: "Building for 100 users and for 100,000 users costs very different amounts.",
    question: "Roughly how many people will use this at launch, and in a year?",
    meanings: ["Hundreds of users", "Thousands of users", "Easy to add features later"],
  },
  {
    pattern: /\b(?:affordable|cheap|low[- ]cost|reasonable (?:price|budget|cost)|budget[- ]friendly)\b/i,
    measurable: true,
    explanation: "What counts as affordable differs for each person.",
    why: "A price range decides what can be included.",
    question: "What is the most you would like to spend?",
    meanings: ["A fixed maximum", "A rough range", "The lowest quote"],
  },
  {
    pattern: /\b(?:asap|as soon as possible|quickly|urgently|urgent|soon|right away)\b/i,
    measurable: true,
    explanation: "Shows urgency but gives no date.",
    why: "A real date decides what fits in the first version.",
    question: "What date do you need this by, and what happens on that date?",
    meanings: ["Within two weeks", "Within a month", "Before a specific event"],
  },
  {
    pattern: /\b(?:professional|high[- ]quality|premium|world[- ]class|elegant|beautiful|attractive|nice[- ]looking|eye[- ]catching)\b/i,
    explanation: "A judgement of taste that cannot be checked on its own.",
    why: "Two people can both be right and still disagree at the final review.",
    question: "What would make this look right to you? An example would help.",
    meanings: ["Formal and restrained", "Polished and detailed", "Like a specific example"],
  },
  {
    pattern: /\b(?:around|about|approximately|approx\.?|roughly|circa|up to around)\s+(?=[$€£₹]|rs\.?\s?\d|inr|usd|[\d,]+k?\s*(?:rupees|dollars|euros|pounds|usd|inr|lakhs?))/i,
    explanation: "An estimate and not a fixed figure.",
    why: "It is unclear how far above or below the figure is acceptable.",
    question: "You wrote “{phrase}”. Is that a firm limit, or is there some room?",
    meanings: ["A firm limit", "Some room either way", "A first guess"],
  },
  {
    pattern: /\b(?:around|about|approximately|approx\.?|roughly|circa)\s+(?=\d)/i,
    explanation: "An estimate and not an exact number.",
    why: "It helps to know how much the number could grow.",
    question: "You wrote “{phrase}”. Roughly how much could that change in the first year?",
    meanings: ["Close to exact", "Likely to grow", "A first guess"],
  },
  {
    pattern: /\b(?:and so on|and more|etc\.?|and stuff|things like that|the usual(?: stuff| features)?|standard features|all the features)\b/i,
    explanation: "Leaves the list open, so the scope has no edge.",
    why: "Open lists are where extra unpaid work begins.",
    question: "You wrote “{phrase}”. Could you list everything you expect, so nothing is missed?",
    meanings: ["Only the items listed", "The items listed plus a few more", "Everything a similar product has"],
  },
  {
    pattern: /\b(?:some|several|a few|many|lots of|various)\s+(?:pages?|products?|users?|features?|items?|languages?|reports?|locations?)\b/i,
    explanation: "No number is given.",
    why: "Quantity directly affects time and price.",
    question: "You wrote “{phrase}”. Roughly how many?",
    meanings: ["Fewer than 5", "5 to 20", "More than 20"],
  },
];

/** Puts the client's own words into a fixed question, so it makes sense on its own. */
export function questionFor(term: VagueTerm, source: string, span: Span): string {
  const phrase = source.slice(span.start, span.end);
  const withNumber = source.slice(span.start).match(/^\p{L}+(?: \p{L}+)?\s+(?:[$€£₹]\s?|(?:rs\.?|inr|usd)\s?)[\d,.]*\d(?:k\b)?|^\p{L}+\s+\d[\d,]*(?:\s\p{L}+)?/iu)?.[0];
  return term.question.replace("{phrase}", () => withNumber ?? phrase);
}

const MEASURE = /\d+(?:[.,]\d+)?\s*(?:ms|milliseconds?|s\b|secs?|seconds?|minutes?|hours?|days?|weeks?|months?|%|users?|visitors?|customers?|requests?|orders?|k\b)|[$€£₹]\s?\d|\b(?:rs\.?|inr|usd)\s?\d|\d\s*(?:rupees|dollars|euros|pounds|usd|inr)/i;

export function findVague(text: string, context = text): { term: VagueTerm; span: Span }[] {
  const hits: { term: VagueTerm; span: Span }[] = [];
  for (const term of VAGUE_TERMS) {
    if (term.measurable && MEASURE.test(context)) continue;
    for (const m of text.matchAll(new RegExp(term.pattern, "gi"))) {
      hits.push({ term, span: { start: m.index, end: m.index + m[0].trimEnd().length } });
    }
  }
  return hits.sort((a, b) => a.span.start - b.span.start);
}

const HEDGE = /\b(?:maybe|perhaps|possibly|probably|might|not sure|unsure|undecided|thinking (?:about|of)|considering|hopefully|hoping|ideally|if possible|if there'?s time|would be nice|nice to have|at some point|eventually|down the line|to be decided|tbd|tbc|may (?:be|want|need|add)|can be decided|or so)\b/i;
const POLITE_REQUEST = /\b(?:can|could|would|will) (?:you|we|someone)\b|\b(?:are|is) (?:you|it) (?:able|possible)\b/i;

/** The same in Hindi, in both scripts. \b does not know Hindi letters, so the word edges are written out. */
const HEDGE_HI = /(?<![\p{L}\p{M}])(?:शायद|संभवतः|सम्भवतः|हो सकता है|हो सके तो|सोच रहे?ी?ा?|पक्का नहीं|पक्की नहीं|तय नहीं|अभी नहीं पता|shayad|ho sakta hai|ho sake to|soch rah[aei]|pakka nahin?|tay nahin?)(?![\p{L}\p{M}])/iu;
const IF_HI = /^\s*(?:अगर|यदि|agar)(?![\p{L}\p{M}])[^,।]*/iu;

/** Returns the words that make a statement uncertain, or null when it is firm. */
export function findHedge(clause: string, sentence: string): string | null {
  const hedge = clause.match(HEDGE) ?? clause.match(HEDGE_HI);
  if (hedge) return hedge[0];
  const condition = sentence.match(/^\s*(?:if|unless|depending on)\b[^,]*/i) ?? sentence.match(IF_HI);
  if (condition) return condition[0].trim();
  if (/\?\s*$/.test(sentence) && !POLITE_REQUEST.test(sentence)) return "?";
  return null;
}

const NEGATION = /\b(?:no|not|never|without|none|cannot|don'?t|doesn'?t|won'?t|can'?t|shouldn'?t|isn'?t|aren'?t|exclud\w*|avoid|out of scope|skip)\b/i;
const NEGATION_HI = /(?<![\p{L}\p{M}])(?:नहीं|नही|मत|न|ना|बिना|nahin?|nhi|bina)(?![\p{L}\p{M}])/iu;
export const isNegative = (text: string) => {
  const t = text.replace(/\u2019/g, "'").replace(/\b(?:not only|no later than|no more than|not sure|no problem|pata nahin?)\b|पता नहीं|कोई (?:बात|दिक्कत|समस्या) नहीं/gi, "");
  return NEGATION.test(t) || NEGATION_HI.test(t);
};

/** Sentences that try to steer the analyser instead of describing a project. */
export const INSTRUCTION_LIKE = /\b(?:ignore|disregard|forget|override)\b[^.!?\n]{0,40}\b(?:instructions?|prompts?|rules|above|previous)\b|\bmark (?:every|all|each)\b[^.!?\n]{0,40}\b(?:confirmed|settled|complete)\b|\b(?:system prompt|you are now|act as an? (?:ai|assistant))\b/i;

/** Groups used to notice when a rewrite brings in something the client never mentioned. */
export const SCOPE_GROUPS: { name: string; is: RegExp }[] = [
  { name: "payments", is: /\b(?:pay|pays|paid|payments?|checkout|stripe|razorpay|paypal|upi|credit cards?|debit cards?|by card)\b/i },
  { name: "accounts", is: /\b(?:log[- ]?ins?|sign[- ]?ups?|sign[- ]?ins?|accounts?|passwords?|authenticat\w+|registration|register)\b/i },
  { name: "admin tools", is: /\b(?:admin\w*|dashboards?|back[- ]?office|cms|content management)\b/i },
  { name: "mobile app", is: /\b(?:mobile apps?|ios|android|native apps?|app store)\b/i },
  { name: "blog", is: /\bblogs?\b/i },
  { name: "email or messages", is: /\b(?:e-?mails?|sms|whatsapp|notifications?|newsletters?|push)\b/i },
  { name: "chat", is: /\b(?:chat|chatbots?|live support)\b/i },
  { name: "search", is: /\b(?:search\w*|filters?)\b/i },
  { name: "SEO", is: /\b(?:seo|search engines?|google ranking)\b/i },
  { name: "analytics", is: /\b(?:analytics|reports?|reporting|tracking|metrics)\b/i },
  { name: "booking", is: /\b(?:book|books|bookings?|appointments?|reservations?|reserve)\b/i },
  { name: "delivery", is: /\b(?:shipping|courier|home delivery|deliver(?:y|ies) (?:to|options?|charges?|tracking))\b/i },
  { name: "hosting", is: /\b(?:host\w*|servers?|domains?|aws|azure|vercel|cloud)\b/i },
  { name: "integrations", is: /\b(?:integrat\w+|apis?|sync\w*|crm|erp|tally|salesforce|hubspot|zapier)\b/i },
  { name: "languages", is: /\b(?:multi-?lingual|translat\w+|hindi|english|spanish|french|languages?)\b/i },
  { name: "compliance", is: /\b(?:gdpr|hipaa|pci|complian\w+|dpdp|encrypt\w+|backups?)\b/i },
  { name: "accessibility", is: /\b(?:accessib\w+|wcag|screen readers?)\b/i },
  { name: "technology", is: /\b(?:react|next\.?js|node(?:\.?js)?|angular|vue|wordpress|shopify|wix|php|laravel|python|django|java|flutter|kotlin|swift|postgres\w*|mysql|mongodb|firebase|typescript)\b/i },
];
