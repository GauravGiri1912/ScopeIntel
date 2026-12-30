import { z } from "zod";
import { DECISION_IDS } from "./decisions";

export const MAX_REQUEST_CHARS = 20_000;
export const MIN_REQUEST_CHARS = 12;

export const REQUIREMENT_CATEGORIES = [
  "functional", "non_functional", "constraint", "stakeholder", "technical", "exclusion",
] as const;
export const DELIVERABLE_CATEGORIES = ["design", "build", "content", "integration", "testing", "launch"] as const;
export const PRIORITIES = ["high", "medium", "low"] as const;

/* ---------- What the AI reader may return. Nothing here is trusted until the gate has checked it. ---------- */

export const ReadingSchema = z.object({
  title: z.string(),
  requirements: z.array(z.object({
    text: z.string(), quote: z.string(), category: z.enum(REQUIREMENT_CATEGORIES),
  })),
  ambiguities: z.array(z.object({
    phrase: z.string(), explanation: z.string(), why: z.string(), question: z.string(), meanings: z.array(z.string()),
  })),
  decisions: z.array(z.object({
    id: z.enum(DECISION_IDS),
    state: z.enum(["stated", "unclear", "absent", "not_needed"]),
    quote: z.string(), question: z.string(), reason: z.string(),
  })),
  contradictions: z.array(z.object({
    summary: z.string(), quoteA: z.string(), quoteB: z.string(), question: z.string(),
  })),
  deliverables: z.array(z.object({
    text: z.string(), quote: z.string(), category: z.enum(DELIVERABLE_CATEGORIES), priority: z.enum(PRIORITIES),
  })),
  suggestions: z.array(z.object({ text: z.string(), reason: z.string() })),
});
export type Reading = z.infer<typeof ReadingSchema>;

/* ---------- The checked, editable brief ---------- */

/** `msg` names the reply the words come from. Without it they come from the original request. */
const Evidence = z.object({ quote: z.string(), start: z.number().int().min(0), end: z.number().int().min(0), msg: z.string().optional() });
export type Evidence = z.infer<typeof Evidence>;

/** client = proved by the client's words. edited = changed by the user. user = added by the user. */
const Origin = z.enum(["client", "edited", "user"]);
export type Origin = z.infer<typeof Origin>;

export const CHECKS = ["found", "added", "vague", "firm", "conflict", "instruction"] as const;
export type CheckId = (typeof CHECKS)[number];

const RequirementSchema = z.object({
  id: z.string(), text: z.string(), category: z.enum(REQUIREMENT_CATEGORIES),
  status: z.enum(["confirmed", "unclear"]), evidence: Evidence.nullable(), note: z.string(), origin: Origin,
  /** Asked for after the agreement, and priced separately. */
  extra: z.boolean().optional(),
});
const AmbiguitySchema = z.object({
  id: z.string(), phrase: z.string(), explanation: z.string(), why: z.string(),
  meanings: z.array(z.string()), evidence: Evidence.nullable(), origin: Origin,
  answer: z.string().default(""), answeredBy: Evidence.nullable().default(null),
});
const DecisionStateSchema = z.object({
  id: z.enum(DECISION_IDS), status: z.enum(["confirmed", "unclear", "missing", "not_needed"]),
  answer: z.string(), evidence: Evidence.nullable(), note: z.string(), origin: Origin,
});
const ContradictionSchema = z.object({
  id: z.string(), summary: z.string(), a: Evidence, b: Evidence, resolution: z.string(),
  resolvedBy: Evidence.nullable().default(null),
});
const DeliverableSchema = z.object({
  id: z.string(), text: z.string(), category: z.enum(DELIVERABLE_CATEGORIES), priority: z.enum(PRIORITIES),
  basis: z.enum(["requested", "suggested", "user"]), evidence: Evidence.nullable(), done: z.boolean(),
  /** Set when the client changed the words this item rested on. */
  flag: z.string().default(""),
  /** What the user decided about work the client did not ask for: in the price, not included, or extra. */
  terms: z.enum(["", "in", "out", "extra"]).optional(),
});
const QuestionSchema = z.object({
  id: z.string(), text: z.string(), why: z.string(), priority: z.enum(PRIORITIES), weight: z.number(),
  related: z.object({ kind: z.enum(["decision", "ambiguity", "contradiction", "check", "user"]), id: z.string(), label: z.string() }),
  origin: Origin,
  /** Only for questions the user added, because every other answer lives in the item it settles. */
  answer: z.string().default(""),
  /** Short answers the client can tap. They can always write their own. */
  options: z.array(z.string()).default([]),
  /** auto = the ranking decides whether it is sent. */
  ask: z.enum(["auto", "always", "never"]).default("auto"),
});
const SuggestionSchema = z.object({ id: z.string(), text: z.string(), reason: z.string() });
const CatchSchema = z.object({ check: z.enum(CHECKS), claim: z.string(), result: z.string() });

const AssumptionSchema = z.object({ decision: z.enum(DECISION_IDS), text: z.string(), include: z.boolean() });
export type Assumption = z.infer<typeof AssumptionSchema>;

/* ---------- Everyday situations, and every time they were run ---------- */

const CheckSchema = z.object({
  id: z.string(), kind: z.enum(["cancel", "runout", "work", "cannot", "access", "promise", "existing", "said", "own"]),
  scene: z.string(), question: z.string(), options: z.array(z.string()), risk: z.string(),
  status: z.enum(["settled", "open"]), answer: z.string(), evidence: Evidence.nullable(), note: z.string(),
  /** Who settled it: the client's words, or the user by hand. */
  by: z.enum(["client", "user"]),
  /** false = settled by a reply, and not accepted by the user yet. */
  seen: z.boolean().optional(),
  /** The accepted answer that a newer one wants to replace. */
  before: z.string().optional(),
  /** Quotes the user did not take as an answer. */
  refused: z.array(z.string()).optional(),
});
export type Check = z.infer<typeof CheckSchema>;
const RunSchema = z.object({
  id: z.string(), at: z.string(),
  /** "first", "edit", or the id of the reply that caused this run. */
  trigger: z.string(),
  results: z.array(z.object({ check: z.string(), status: z.enum(["settled", "open"]), answer: z.string() })),
});
export type Run = z.infer<typeof RunSchema>;

/** What the AI judge returns. situations.ts checks every quote and decides. */
export const VerdictSchema = z.object({ id: z.string(), settled: z.boolean(), answer: z.string(), quote: z.string(), doubt: z.string() });
export type Verdict = z.infer<typeof VerdictSchema>;
export const SituationsSchema = z.object({
  clear: z.array(z.object({ words: z.string(), scene: z.string(), question: z.string(), options: z.array(z.string()), risk: z.string() })),
  open: z.array(z.object({ kind: z.enum(["cancel", "runout", "work", "cannot", "access", "promise", "existing"]), scene: z.string(), question: z.string(), options: z.array(z.string()), risk: z.string() })),
});
export type Situations = z.infer<typeof SituationsSchema>;

/* ---------- What the client said next ---------- */

export const TARGET_KINDS = ["requirement", "decision", "ambiguity", "contradiction", "question", "check"] as const;
const TargetSchema = z.object({ kind: z.enum(TARGET_KINDS), id: z.string() });
export type Target = z.infer<typeof TargetSchema>;

/** One checked point from a reply. Nothing changes in the brief until the user accepts it. */
const ProposalSchema = z.object({
  id: z.string(), kind: z.enum(["answer", "change", "new"]), targets: z.array(TargetSchema),
  evidence: Evidence, firm: z.boolean(), note: z.string(),
  /** The assumption the client agreed to, or the wording of a new request. */
  text: z.string(), agrees: z.boolean(), side: z.enum(["a", "b", "none"]),
  category: z.enum(REQUIREMENT_CATEGORIES), state: z.enum(["open", "accepted", "skipped"]),
  /** Work the AI thinks this may touch. Shown as something to check, never as a fact. */
  impacts: z.array(z.object({ kind: z.enum(["requirement", "decision", "deliverable"]), id: z.string(), label: z.string(), reason: z.string() })).default([]),
});
export type Proposal = z.infer<typeof ProposalSchema>;

const ReplySchema = z.object({
  id: z.string(), text: z.string(), at: z.string(), engine: z.enum(["ai", "basic"]),
  proposals: z.array(ProposalSchema), unused: z.array(Evidence), caught: z.array(z.string()),
  /** The numbered message this reply answers. */
  sent: z.string().default(""),
  /** Set when the client answered through their own link. */
  share: z.string().default(""),
  /** The client read the page in Hindi, so a tapped answer is our English option and not their wording. */
  hindi: z.boolean().optional(),
});
export type Reply = z.infer<typeof ReplySchema>;

const HistorySchema = z.object({
  id: z.string(), at: z.string(), reply: z.string(), kind: z.enum(["answer", "change", "new"]),
  label: z.string(), before: z.string(), after: z.string(), evidence: Evidence, effects: z.array(z.string()),
});

/* ---------- What both sides agreed on, and what came after ---------- */

const LineSchema = z.object({ id: z.string(), group: z.enum(["included", "limits", "behaves", "decided", "handover", "excluded", "extra", "assumed", "open"]), label: z.string(), text: z.string() });
export type Line = z.infer<typeof LineSchema>;
const VersionSchema = z.object({
  id: z.string(), n: z.number().int().min(1), at: z.string(), price: z.string(), lines: z.array(LineSchema),
  /** draft = nobody has answered yet. issue = the client wants something changed. */
  state: z.enum(["draft", "agreed", "issue"]), by: z.string(),
  /** link = the client answered on their page. told = the user recorded what the client said elsewhere. */
  how: z.enum(["", "link", "told"]), answeredAt: z.string(), note: z.string(),
  share: z.object({ id: z.string(), token: z.string(), expires: z.string() }).nullable(),
});
export type Version = z.infer<typeof VersionSchema>;
const ChangeRequestSchema = z.object({
  id: z.string(), at: z.string(), version: z.number().int(), reply: z.string(), kind: z.enum(["change", "new"]), text: z.string(), quote: z.string(),
  verdict: z.enum(["changes", "excluded", "extra", "similar", "outside"]), line: z.string(),
  choice: z.enum(["included", "extra", "later"]), price: z.string(), time: z.string(),
});
export type ChangeRequest = z.infer<typeof ChangeRequestSchema>;
/** A change the user made by hand. */
const OwnChangeSchema = z.object({ id: z.string(), at: z.string(), ref: z.string(), what: z.string(), before: z.string(), after: z.string() });
export type OwnChange = z.infer<typeof OwnChangeSchema>;

/** One AI call that really happened: which model answered, which ones could not, and what the code did not accept. */
const StepSchema = z.object({
  job: z.enum(["read", "imagine", "test", "reply", "translate"]), model: z.string(), ms: z.number(),
  tried: z.array(z.object({ model: z.string(), why: z.string() })), made: z.number().int(), stopped: z.number().int(),
});
export type Step = z.infer<typeof StepSchema>;
/** What the API says about one call. The rest of a step is counted when the answer has been checked. */
export const CallSchema = StepSchema.pick({ model: true, ms: true, tried: true });
export type Call = z.infer<typeof CallSchema>;
export const MAX_STEPS = 60;

export const BriefSchema = z.object({
  version: z.literal(2),
  id: z.string(), title: z.string(), createdAt: z.string(), updatedAt: z.string(),
  engine: z.enum(["ai", "basic"]), model: z.string(),
  source: z.string(),
  requirements: z.array(RequirementSchema),
  ambiguities: z.array(AmbiguitySchema),
  decisions: z.array(DecisionStateSchema),
  contradictions: z.array(ContradictionSchema),
  deliverables: z.array(DeliverableSchema),
  questions: z.array(QuestionSchema),
  suggestions: z.array(SuggestionSchema),
  /** What the AI claimed and the code did not accept as written. */
  caught: z.array(CatchSchema),
  /** Sentences no section uses, so nothing the client wrote disappears silently. */
  unused: z.array(Evidence),
  assumptions: z.array(AssumptionSchema),
  checks: z.array(CheckSchema),
  /** ai = fitted to this project. plain = our fixed versions, because no AI was available. */
  checkSource: z.enum(["ai", "plain"]),
  runs: z.array(RunSchema),
  /** The name the client sees on their page. */
  from: z.string().max(80).default(""),
  /** The link that is waiting for an answer. */
  share: z.object({ id: z.string(), token: z.string(), at: z.string(), expires: z.string(), sent: z.string(), items: z.array(z.object({ id: z.string(), kind: z.enum(["question", "assumption"]) })),
    /** The Hindi lines on the page by their English text, how many points stayed in English, and whether the AI could not help. */
    hindi: z.object({ lines: z.record(z.string(), z.string()), left: z.number().int(), busy: z.boolean() }).optional() }).nullable().default(null),
  /** null = keep generating the message from the brief. A string = the user has edited it. */
  message: z.string().nullable(),
  /** The message as the user last copied it, so a reply such as "1. yes" can be matched to its question. */
  sent: z.string().default(""),
  replies: z.array(ReplySchema).default([]),
  history: z.array(HistorySchema).default([]),
  versions: z.array(VersionSchema).default([]),
  requests: z.array(ChangeRequestSchema).default([]),
  log: z.array(OwnChangeSchema).default([]),
  steps: z.array(StepSchema).default([]),
  /** Set when the first message was taken from a chat. Counts, and the short answers that prove nothing. */
  chat: z.object({ clients: z.array(z.string()), used: z.number().int(), others: z.number().int(), older: z.number().int(), short: z.array(z.object({ you: z.string(), client: z.string() })) }).nullable().default(null),
  /** Set on the sample that ships with the app: the day its AI results were recorded. */
  sample: z.object({ recorded: z.string(), answered: z.boolean() }).nullable().default(null),
});
export type Brief = z.infer<typeof BriefSchema>;
export type Requirement = Brief["requirements"][number];
export type Ambiguity = Brief["ambiguities"][number];
export type DecisionState = Brief["decisions"][number];
export type Contradiction = Brief["contradictions"][number];
export type Deliverable = Brief["deliverables"][number];
export type Question = Brief["questions"][number];
export type Caught = Brief["caught"][number];

export const AnalyzeRequestSchema = z.object({
  request: z.string()
    .max(MAX_REQUEST_CHARS, `Please keep the request under ${MAX_REQUEST_CHARS.toLocaleString("en-IN")} characters.`)
    .refine((v) => v.trim().length >= MIN_REQUEST_CHARS, "Paste the client's message first. A sentence or two is enough."),
});
export const CheckRequestSchema = AnalyzeRequestSchema.extend({
  replies: z.array(z.object({ sent: z.string().max(MAX_REQUEST_CHARS), text: z.string().max(MAX_REQUEST_CHARS) })).max(20),
  checks: z.array(z.object({ id: z.string().max(60), scene: z.string().max(400), question: z.string().max(400) })).min(1).max(20),
}).refine((v) => v.replies.reduce((n, r) => n + r.sent.length + r.text.length, v.request.length) <= 80_000, "This project has too much text to check at once.");
export type CheckRequest = z.infer<typeof CheckRequestSchema>;
/** What the AI may return about a reply. It only points at things. The code checks every quote and writes every change. */
export const replyReadingSchema = (open: string[], settled: string[], work: string[] = []) => {
  const ref = (list: string[]) => z.enum((list.length ? list : ["none"]) as [string, ...string[]]);
  return z.object({
    answers: z.array(z.object({ ref: ref(open), quote: z.string(), settles: z.boolean(), agrees: z.boolean(), side: z.enum(["a", "b", "none"]) })),
    changes: z.array(z.object({ ref: ref(settled), quote: z.string() })),
    additions: z.array(z.object({ text: z.string(), quote: z.string(), category: z.enum(REQUIREMENT_CATEGORIES) })),
    impacts: z.array(z.object({ quote: z.string(), ref: ref([...settled, ...work]), reason: z.string() })),
  });
};
export type ReplyReading = z.infer<ReturnType<typeof replyReadingSchema>>;

const PointSchema = z.object({ ref: z.string().regex(/^[PKW]\d{1,3}$/), text: z.string().max(3000), assumption: z.string().max(400) });
export const ReplyRequestSchema = z.object({
  reply: z.string().max(MAX_REQUEST_CHARS, `Please keep the reply under ${MAX_REQUEST_CHARS.toLocaleString("en-IN")} characters.`).refine((v) => v.trim().length >= 2, "Paste the client's reply first."),
  message: z.string().max(MAX_REQUEST_CHARS),
  open: z.array(PointSchema).max(150), settled: z.array(PointSchema).max(150), work: z.array(PointSchema).max(60).default([]),
});
export type ReplyRequest = z.infer<typeof ReplyRequestSchema>;

/** English lines from the client's page that still need Hindi. */
export const TranslateRequestSchema = z.object({ lines: z.array(z.string().trim().min(1).max(600)).min(1).max(70) });
export type TranslateRequest = z.infer<typeof TranslateRequestSchema>;
