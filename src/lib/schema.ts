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

const Evidence = z.object({ quote: z.string(), start: z.number().int().min(0), end: z.number().int().min(0) });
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
});
const DecisionStateSchema = z.object({
  id: z.enum(DECISION_IDS), status: z.enum(["confirmed", "unclear", "missing", "not_needed"]),
  answer: z.string(), evidence: Evidence.nullable(), note: z.string(), origin: Origin,
});
const ContradictionSchema = z.object({
  id: z.string(), summary: z.string(), a: Evidence, b: Evidence, resolution: z.string(),
});
const DeliverableSchema = z.object({
  id: z.string(), text: z.string(), category: z.enum(DELIVERABLE_CATEGORIES), priority: z.enum(PRIORITIES),
  basis: z.enum(["requested", "suggested", "user"]), evidence: Evidence.nullable(), done: z.boolean(),
});
const QuestionSchema = z.object({
  id: z.string(), text: z.string(), why: z.string(), priority: z.enum(PRIORITIES), weight: z.number(),
  related: z.object({ kind: z.enum(["decision", "ambiguity", "contradiction", "user"]), id: z.string(), label: z.string() }),
  origin: Origin,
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
