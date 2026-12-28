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
});
const QuestionSchema = z.object({
  id: z.string(), text: z.string(), why: z.string(), priority: z.enum(PRIORITIES), weight: z.number(),
  related: z.object({ kind: z.enum(["decision", "ambiguity", "contradiction", "user"]), id: z.string(), label: z.string() }),
  origin: Origin,
  /** Only for questions the user added, because every other answer lives in the item it settles. */
  answer: z.string().default(""),
});
const SuggestionSchema = z.object({ id: z.string(), text: z.string(), reason: z.string() });
const CatchSchema = z.object({ check: z.enum(CHECKS), claim: z.string(), result: z.string() });

export const BlindSpotSchema = z.object({
  decision: z.enum(DECISION_IDS), kind: z.enum(["shared", "split"]),
  /** Option ids chosen by each builder, in builder order. */
  votes: z.array(z.object({ builder: z.string(), option: z.string() })),
  assumption: z.string(), include: z.boolean(),
});
export type BlindSpot = z.infer<typeof BlindSpotSchema>;

/* ---------- What the client said next ---------- */

export const TARGET_KINDS = ["requirement", "decision", "ambiguity", "contradiction", "question"] as const;
const TargetSchema = z.object({ kind: z.enum(TARGET_KINDS), id: z.string() });
export type Target = z.infer<typeof TargetSchema>;

/** One checked point from a reply. Nothing changes in the brief until the user accepts it. */
const ProposalSchema = z.object({
  id: z.string(), kind: z.enum(["answer", "change", "new"]), targets: z.array(TargetSchema),
  evidence: Evidence, firm: z.boolean(), note: z.string(),
  /** The assumption the client agreed to, or the wording of a new request. */
  text: z.string(), agrees: z.boolean(), side: z.enum(["a", "b", "none"]),
  category: z.enum(REQUIREMENT_CATEGORIES), state: z.enum(["open", "accepted", "skipped"]),
});
export type Proposal = z.infer<typeof ProposalSchema>;

const ReplySchema = z.object({
  id: z.string(), text: z.string(), at: z.string(), engine: z.enum(["ai", "basic"]),
  proposals: z.array(ProposalSchema), unused: z.array(Evidence), caught: z.array(z.string()),
});
export type Reply = z.infer<typeof ReplySchema>;

const HistorySchema = z.object({
  id: z.string(), at: z.string(), reply: z.string(), kind: z.enum(["answer", "change", "new"]),
  label: z.string(), before: z.string(), after: z.string(), evidence: Evidence, effects: z.array(z.string()),
});

export const BriefSchema = z.object({
  version: z.literal(1),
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
  blindSpots: z.array(BlindSpotSchema),
  blindSpotSource: z.enum(["pending", "live", "fixed", "failed"]),
  /** null = keep generating the message from the brief. A string = the user has edited it. */
  message: z.string().nullable(),
  /** The message as the user last copied it, so a reply such as "1. yes" can be matched to its question. */
  sent: z.string().default(""),
  replies: z.array(ReplySchema).default([]),
  history: z.array(HistorySchema).default([]),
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
export const BlindSpotRequestSchema = AnalyzeRequestSchema.extend({
  open: z.array(z.enum(DECISION_IDS)).min(1).max(DECISION_IDS.length),
});
/** What the AI may return about a reply. It only points at things. The code checks every quote and writes every change. */
export const replyReadingSchema = (open: string[], settled: string[]) => {
  const ref = (list: string[]) => z.enum((list.length ? list : ["none"]) as [string, ...string[]]);
  return z.object({
    answers: z.array(z.object({ ref: ref(open), quote: z.string(), settles: z.boolean(), agrees: z.boolean(), side: z.enum(["a", "b", "none"]) })),
    changes: z.array(z.object({ ref: ref(settled), quote: z.string() })),
    additions: z.array(z.object({ text: z.string(), quote: z.string(), category: z.enum(REQUIREMENT_CATEGORIES) })),
  });
};
export type ReplyReading = z.infer<ReturnType<typeof replyReadingSchema>>;

const PointSchema = z.object({ ref: z.string().regex(/^[PK]\d{1,3}$/), text: z.string().max(3000), assumption: z.string().max(400) });
export const ReplyRequestSchema = z.object({
  reply: z.string().max(MAX_REQUEST_CHARS, `Please keep the reply under ${MAX_REQUEST_CHARS.toLocaleString("en-IN")} characters.`).refine((v) => v.trim().length >= 2, "Paste the client's reply first."),
  message: z.string().max(MAX_REQUEST_CHARS),
  open: z.array(PointSchema).max(150), settled: z.array(PointSchema).max(150),
});
export type ReplyRequest = z.infer<typeof ReplyRequestSchema>;
