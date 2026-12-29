/**
 * The decisions a project needs before work starts. Fixed in code, so what counts as
 * "missing" never depends on what an AI model happens to think of.
 */
export const DECISION_IDS = [
  "features", "pages", "deadline", "budget", "content", "style", "payment", "hosting",
  "approver", "revisions", "done", "users", "platform", "integrations", "performance", "security", "upkeep",
] as const;
export type DecisionId = (typeof DECISION_IDS)[number];

export interface DecisionOption {
  id: string;
  label: string;
  /** Plain sentence used in the client message. Written by us, not by a model. */
  assume: string;
}

export interface Decision {
  id: DecisionId;
  label: string;
  hint: string;
  why: string;
  question: string;
  /** Higher is asked sooner. 70 and above blocks a reliable quote or start. */
  weight: number;
  /** Every project needs an answer, whatever the client is building. */
  always: boolean;
  options: DecisionOption[];
  /** Short answers the client can tap, in their own voice. */
  choices?: string[];
  /** Used by Basic mode, and as a safety net for the AI reader. */
  keywords: RegExp;
}

export const DECISIONS: Decision[] = [
  {
    id: "features", label: "Main features", weight: 95, always: true,
    hint: "what people must be able to do with the finished product",
    why: "Features decide most of the time and cost.",
    question: "What must people be able to do with this on day one?",
    options: [],
    keywords: /\b(?:should be able to|able to|can (?:order|book|buy|pay|search|upload|see|track)|features?|allow|lets?|online orders?|sell|upload|track|manage)\b/i,
  },
  {
    id: "pages", label: "Pages or screens", weight: 72, always: false,
    hint: "which pages or screens are included, or how many",
    why: "The number of different pages drives design time.",
    question: "Which pages or screens do you need in the first version?",
    options: [
      { id: "1-3", label: "1 to 3", assume: "The first version has up to 3 pages." },
      { id: "4-6", label: "4 to 6", assume: "The first version has about 5 pages." },
      { id: "7-12", label: "7 to 12", assume: "The first version has about 10 pages." },
      { id: "13+", label: "More than 12", assume: "The first version has more than 12 pages." },
    ],
    keywords: /\b(?:home ?page|pages?|screens?|one-page|landing page|sections?)\b/i,
  },
  {
    id: "deadline", label: "Deadline", weight: 88, always: true,
    hint: "the date or event the work must be ready for",
    why: "A date decides what fits in the first version.",
    question: "What date must this be ready by, and is that date fixed?",
    options: [
      { id: "under-2w", label: "Under 2 weeks", assume: "The work is delivered within 2 weeks." },
      { id: "2-4w", label: "2 to 4 weeks", assume: "The work is delivered in 2 to 4 weeks." },
      { id: "1-3m", label: "1 to 3 months", assume: "The work is delivered in 1 to 3 months." },
      { id: "over-3m", label: "Over 3 months", assume: "The work takes more than 3 months." },
    ],
    keywords: /\b(?:deadline|due|launch|go live|before|by (?:the )?(?:\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|end|next|mon|tue|wed|thu|fri|sat|sun)|within \d|asap|urgent\w*|quickly|soon|weeks?|months?)\b/i,
  },
  {
    id: "budget", label: "Budget", weight: 86, always: true,
    hint: "how much the client will spend",
    why: "Budget decides which features are realistic.",
    question: "What budget have you set aside, and is it a fixed limit?",
    options: [
      { id: "fixed", label: "One fixed price", assume: "You prefer one fixed price for the whole job." },
      { id: "range", label: "A price range", assume: "You are happy to start from a price range." },
      { id: "hourly", label: "Hourly", assume: "The work is charged by the hour." },
    ],
    keywords: /\b(?:budget|cost|price|spend|afford\w*|cheap|rupees|dollars|usd|inr|lakhs?|quote)\b|[$€£₹]\s?\d/i,
  },
  {
    id: "content", label: "Text and photos", weight: 74, always: false,
    hint: "who supplies the text, photos and other content",
    why: "Waiting for content is a common cause of delay.",
    question: "Who will write the text and supply the photos?",
    choices: ["We will send both", "You write the text, we approve it", "We send rough notes, you finish them"],
    options: [
      { id: "client", label: "Client supplies it", assume: "You supply all the text and photos." },
      { id: "builder", label: "Builder writes it", assume: "We write the text, and you approve it." },
      { id: "shared", label: "Shared", assume: "You send rough notes, and we edit them into final text." },
      { id: "extra", label: "Charged separately", assume: "Writing and photography are charged separately." },
    ],
    keywords: /\b(?:photos?|pictures?|images?|text|copy|content|write|written|descriptions?|videos?)\b/i,
  },
  {
    id: "style", label: "Look and feel", weight: 58, always: false,
    hint: "brand, colours, examples the client likes",
    why: "Taste is the hardest thing to agree on late.",
    question: "Do you have a logo, brand colours or example sites we should follow?",
    choices: ["Yes, follow our logo and colours", "No, please suggest a new look"],
    options: [
      { id: "brand", label: "Follow existing brand", assume: "We follow your existing logo and colours." },
      { id: "new", label: "Propose a new look", assume: "We propose a new look for you to approve." },
      { id: "template", label: "Use a ready-made theme", assume: "We adapt a ready-made design theme." },
    ],
    keywords: /\b(?:logo|colou?rs?|brand\w*|design|look|style|theme|modern|elegant|minimal\w*|font)\b/i,
  },
  {
    id: "payment", label: "How customers pay", weight: 82, always: false,
    hint: "whether and how the client's customers pay through the product",
    why: "Online payment adds setup, fees and testing.",
    question: "Should customers pay online, or in person when they receive the order?",
    choices: ["Online, when they order", "In person", "Both, the customer picks"],
    options: [
      { id: "online", label: "Pay online", assume: "Customers pay online when they order." },
      { id: "offline", label: "Pay in person", assume: "Customers pay in person, not online." },
      { id: "both", label: "Both", assume: "Customers can pay online or in person." },
      { id: "none", label: "No payments", assume: "No payments are taken through the product." },
    ],
    keywords: /\b(?:pay|pays|payments?|checkout|cards?|upi|stripe|razorpay|paypal|cash|cod|on (?:pickup|collection|delivery))\b/i,
  },
  {
    id: "hosting", label: "Hosting and domain", weight: 60, always: false,
    hint: "who owns and pays for the web address and hosting",
    why: "Someone must own and renew these accounts.",
    question: "Do you already have a web address and hosting, or should we set them up?",
    choices: ["We already have both", "Please set them up for us"],
    options: [
      { id: "client-has", label: "Client already has it", assume: "You already have a web address and hosting." },
      { id: "client-pays", label: "Builder sets up, client pays", assume: "We set up the hosting, and you own and pay for the account." },
      { id: "included", label: "Included in the price", assume: "The first year of hosting is included in our price." },
    ],
    keywords: /\b(?:host(?:ing|ed)?|domain|server|web address|url|cloud|deploy\w*)\b/i,
  },
  {
    id: "approver", label: "Who approves the work", weight: 70, always: true,
    hint: "the person who gives the final yes",
    why: "Work can be redone when a new decision-maker appears late.",
    question: "Who will give the final approval?",
    choices: ["I will", "Someone above me", "Several of us together"],
    options: [
      { id: "writer", label: "The person who wrote", assume: "You personally give the final approval." },
      { id: "owner", label: "A more senior person", assume: "The business owner or a manager gives the final approval." },
      { id: "group", label: "Several people", assume: "Several people approve the work together." },
    ],
    keywords: /\b(?:approv\w+|sign(?:s|ed)?[- ]?off|final say|decision[- ]maker|my (?:boss|manager|partner) (?:will|decides))\b/i,
  },
  {
    id: "revisions", label: "Rounds of changes", weight: 66, always: true,
    hint: "how many rounds of changes are included",
    why: "Unlimited changes make any fixed price unsafe.",
    question: "How many rounds of changes do you expect to be included?",
    choices: ["One round", "Two rounds", "Three rounds"],
    options: [
      { id: "1", label: "1 round", assume: "One round of changes is included." },
      { id: "2", label: "2 rounds", assume: "Two rounds of changes are included." },
      { id: "3", label: "3 rounds", assume: "Three rounds of changes are included." },
      { id: "open", label: "No fixed limit", assume: "There is no fixed limit on changes." },
    ],
    keywords: /\b(?:revisions?|rounds? of (?:changes|edits|feedback)|unlimited changes)\b/i,
  },
  {
    id: "done", label: "What counts as finished", weight: 78, always: true,
    hint: "how both sides will agree the work is complete",
    why: "Without this, a project has no clear end.",
    question: "What needs to be working for you to call this finished?",
    choices: ["Every item on our agreed list", "It is live and working", "I approve it in writing"],
    options: [
      { id: "live", label: "It is live", assume: "The work is finished when it is live and working." },
      { id: "signed", label: "Written approval", assume: "The work is finished when you approve it in writing." },
      { id: "listed", label: "Every listed item works", assume: "The work is finished when every item in the agreed brief works." },
      { id: "support", label: "After a support period", assume: "The work is finished after a short support period." },
    ],
    keywords: /\b(?:acceptance|definition of done|finished when|complete when|done when|success (?:means|looks))\b/i,
  },
  {
    id: "users", label: "Who will use it", weight: 68, always: false,
    hint: "user types and what each may do, when the product has accounts or staff users",
    why: "Each type of user needs their own screens and permissions.",
    question: "Who will use this, and should different people have different access?",
    options: [
      { id: "public", label: "Public visitors only", assume: "It is for public visitors, with no logins." },
      { id: "public-admin", label: "Visitors and one admin", assume: "It is for public visitors, plus one admin login for you." },
      { id: "accounts", label: "Customer accounts and staff", assume: "Customers have accounts, and your staff have a separate login." },
      { id: "roles", label: "Several staff roles", assume: "Several staff roles have different access." },
    ],
    keywords: /\b(?:users?|roles?|staff|admins?|customers?|students?|patients?|employees|members|managers|teachers?|parents)\b/i,
  },
  {
    id: "platform", label: "Web, mobile or both", weight: 76, always: false,
    hint: "website, phone app or both, when the client has not made it clear",
    why: "A phone app is a separate piece of work from a website.",
    question: "Do you need a website that works on phones, or an app from the app stores?",
    choices: ["A website that works on phones", "An app from the app stores", "Both of them"],
    options: [
      { id: "web", label: "Website that works on phones", assume: "It is a website that also works well on phones." },
      { id: "both", label: "Website and phone app", assume: "It includes both a website and a phone app." },
      { id: "app", label: "Phone app only", assume: "It is a phone app only." },
    ],
    keywords: /\b(?:website|web ?site|web app|landing page|site|mobile app|ios|android|phone app|desktop|online shop|online store|portal)\b/i,
  },
  {
    id: "integrations", label: "Connections to other systems", weight: 64, always: false,
    hint: "existing tools or systems the product must connect to",
    why: "Each connection depends on another company's system.",
    question: "Does this need to connect to any system you already use?",
    options: [
      { id: "none", label: "None", assume: "It does not connect to any other system." },
      { id: "basic", label: "Email and payments only", assume: "It connects only to email and a payment service." },
      { id: "business", label: "Existing business systems", assume: "It connects to the business systems you already use." },
    ],
    keywords: /\b(?:integrat\w+|connect(?:s|ed)? (?:to|with)|sync\w*|api|crm|erp|tally|salesforce|hubspot|quickbooks|google sheets|existing (?:system|software))\b/i,
  },
  {
    id: "performance", label: "Expected number of users", weight: 48, always: false,
    hint: "expected traffic, data size or speed, when size clearly matters",
    why: "Large numbers of users need a different setup.",
    question: "Roughly how many people do you expect to use this each day?",
    choices: ["Under 100", "100 to 1,000", "More than 1,000"],
    options: [
      { id: "small", label: "Normal small-business traffic", assume: "We plan for normal small-business traffic." },
      { id: "medium", label: "Thousands a day", assume: "We plan for a few thousand visitors a day." },
      { id: "large", label: "Very large", assume: "We plan for very large traffic from the start." },
    ],
    keywords: /\b(?:\d[\d,]* (?:users|visitors|customers|orders)|concurrent|traffic|load time|uptime|seconds)\b/i,
  },
  {
    id: "security", label: "Private data and rules", weight: 71, always: false,
    hint: "personal, health or financial data and legal rules, when such data is involved",
    why: "Sensitive data brings legal duties.",
    question: "Will this hold personal or sensitive information, and must you follow specific rules?",
    options: [
      { id: "basic", label: "Standard protection", assume: "Standard protection is enough, with no special legal rules." },
      { id: "personal", label: "Personal data", assume: "It stores personal data such as names and contact details." },
      { id: "regulated", label: "Regulated data", assume: "It must follow specific rules for sensitive data." },
    ],
    keywords: /\b(?:gdpr|hipaa|pci|complian\w+|dpdp|encrypt\w+|personal data|medical|confidential|privacy)\b/i,
  },
  {
    id: "upkeep", label: "Updates after launch", weight: 52, always: false,
    hint: "who updates and looks after the product after launch",
    why: "Editing tools for the client are extra work.",
    question: "After launch, would you like to update it yourself?",
    choices: ["Yes, we will update it", "No, you do it for us"],
    options: [
      { id: "client", label: "Client can edit it", assume: "You can edit the content yourself after launch." },
      { id: "builder", label: "Builder makes changes", assume: "We make any changes for you after launch." },
      { id: "plan", label: "Monthly care plan", assume: "A monthly care plan covers updates after launch." },
    ],
    keywords: /\b(?:maintain|maintenance|update (?:it|the|stock|content|pages)|edit (?:it|the|pages|content)|ourselves|myself|after launch|ongoing support)\b/i,
  },
];

export const DECISION: Record<DecisionId, Decision> = Object.fromEntries(
  DECISIONS.map((d) => [d.id, d]),
) as Record<DecisionId, Decision>;

/** Points a client rarely thinks about. They are listed when missing, but never hold up a price or push out plain questions. */
export const TECHNICAL = new Set<DecisionId>(["integrations", "performance", "security"]);
export const isBlocking = (id: DecisionId) => DECISION[id].weight >= 70 && !TECHNICAL.has(id);

/** Nobody else can sensibly guess these, so they are always asked and never assumed. */
export const CLIENT_ONLY = new Set<DecisionId>(["features", "deadline", "budget"]);
/** A vague word only unsettles a decision when the word is about that decision. */
export const VAGUE_MATTERS = new Set<DecisionId>(["deadline", "budget", "style", "performance", "security", "content"]);
