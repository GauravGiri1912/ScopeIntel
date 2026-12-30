import { assembleBrief } from "../assemble";
import type { Brief, Call, Check, CheckRequest, ReplyReading, ReplyRequest, Situations, Step, Verdict } from "../schema";
import { ReadingSchema, replyReadingSchema, SituationsSchema, VerdictSchema } from "../schema";
import { applyRun, decide } from "../situations";
import { locate } from "../text";
import { z } from "zod";
import { JUDGE_SYSTEM, judgePrompt, readerPrompt, READER_SYSTEM, replyPrompt, REPLY_SYSTEM, HINDI_SYSTEM, hindiPrompt, SITUATION_SYSTEM, situationPrompt } from "./prompts";
import { generateFirst, type AIProvider } from "./provider";

/** What the screen shows while it works. Every line comes from a step that has really finished. */
export type Progress =
  | { type: "read"; asked: number; confirmed: number; dropped: number; conflicts: number }
  | { type: "imagined"; scenes: string[] }
  | { type: "tested"; settled: number; open: number }
  | { type: "skipped"; step: "imagined" | "tested" };

const blank = (c: Omit<Situations["open"][number], "kind"> & { kind: Check["kind"] }): Omit<Check, "id"> => {
  const t = (s: string) => s.replace(/\s+/g, " ").trim();
  const end = (s: string, mark: string) => (!s || /[.!?]$/.test(s) ? s : s + mark);
  // "Customer disappointment" explains nothing, so a risk that is not a sentence is left out.
  const risk = t(c.risk);
  return { kind: c.kind, scene: end(t(c.scene), "."), question: end(t(c.question), "?"), options: c.options.map(t).filter(Boolean).slice(0, 4), risk: risk.split(" ").length < 5 ? "" : end(risk, "."), status: "open", answer: "", evidence: null, note: "", by: "client" };
};

/** A client can answer from how they run their business, never from how software works. Weaker models forget this rule, so code holds it. */
const TECHNICAL = /\b(?:databases?|csv|apis?|servers?|scal(?:e|able|ability)|sso|adapters?|scripts?|systems?|log ?ins?|automat\w+|manually|users?|storage|dashboards?|integrat\w+|authenticat\w+|sync\w*|bulk|native|backend|software|websites?|apps?)\b/i;
const plainEnough = (c: { question: string; options: string[] }) => !TECHNICAL.test([c.question, ...c.options].join(" "));

/** Keeps one situation of each open kind, and only those "clear" moments whose words the client really wrote. */
export function pickSituations(source: string, s: Situations): Omit<Check, "id">[] {
  const seen = new Set<string>();
  const open = s.open.filter((c) => c.scene.trim() && c.question.trim() && plainEnough(c) && !seen.has(c.kind) && seen.add(c.kind)).slice(0, 5);
  const clear = s.clear.filter((c) => c.question.trim() && locate(source, c.words)).slice(0, 2);
  return [...open.map(blank), ...clear.map((c) => blank({ ...c, kind: "said" }))];
}

export async function judge(ai: AIProvider[], input: CheckRequest, signal: AbortSignal, onCall?: (c: Call) => void): Promise<Verdict[]> {
  const ids = input.checks.map((c) => c.id) as [string, ...string[]];
  const schema = z.object({ verdicts: z.array(VerdictSchema.extend({ id: z.enum(ids) })) }).refine((v) => ids.every((id) => v.verdicts.some((x) => x.id === id)), "Give one verdict for every id.");
  return (await generateFirst(ai, { tier: "judge", system: JUDGE_SYSTEM, prompt: judgePrompt(input), schema, signal, onCall })).data.verdicts;
}

/**
 * Two readers work side by side: one sorts what the message says, the other imagines the finished product in use.
 * Then a judge tests each situation against the client's words. Code checks every quote in all three answers.
 * If only the situations fail, the brief is still useful, so our plain versions are shown and labelled.
 */
export async function analyze(ai: AIProvider[], request: string, signal: AbortSignal, tell: (p: Progress) => void = () => {}): Promise<Brief> {
  const calls: Partial<Record<Step["job"], Call>> = {};
  const reading = generateFirst(ai, { tier: "reader", system: READER_SYSTEM, prompt: readerPrompt(request), schema: ReadingSchema, signal, onCall: (c) => { calls.read = c; } }).then((r) => {
    const b = assembleBrief(request, r.data, { engine: "ai", model: r.model });
    tell({ type: "read", asked: b.requirements.length, confirmed: b.requirements.filter((x) => x.status === "confirmed").length, dropped: b.caught.length, conflicts: b.contradictions.length });
    return r;
  });
  const testing = generateFirst(ai, { tier: "judge", system: SITUATION_SYSTEM, prompt: situationPrompt(request), schema: SituationsSchema.refine((s) => pickSituations(request, { ...s, clear: [] }).length >= 3, "Write 5 open moments, each of a different kind, with questions and options about people, money and work, and no technical words such as system, website, import, login or database."), signal, onCall: (c) => { calls.imagine = c; } })
    .then(async (r) => {
      const list = pickSituations(request, r.data).map((c, i) => ({ ...c, id: `s${i + 1}` }));
      tell({ type: "imagined", scenes: list.map((c) => c.scene) });
      let verdicts: Verdict[] = [];
      try {
        verdicts = await judge(ai, { request, replies: [], checks: list }, signal, (c) => { calls.test = c; });
      } catch (e) {
        if (signal.aborted) throw e;
        tell({ type: "skipped", step: "tested" });
      }
      // A moment that should have been clear but has no proof was never a real gap, so it is dropped.
      const kept = list.filter((c) => c.kind !== "said" || decide({ source: request, replies: [] }, c, verdicts.find((v) => v.id === c.id)).status === "settled");
      return { kept, verdicts, made: r.data.open.length + r.data.clear.length, list };
    })
    .catch(() => { tell({ type: "skipped", step: "imagined" }); return null; });

  const [{ data, model }, tested] = await Promise.all([reading, testing]);
  // Ids are given again from s1, so the verdicts follow their situation to its new id.
  const renamed = tested?.kept.map((c, i) => ({ from: c.id, to: `s${i + 1}` })) ?? [];
  const brief = assembleBrief(request, data, { engine: "ai", model }, tested?.kept);
  const done = applyRun(brief, (tested?.verdicts ?? []).flatMap((v) => { const n = renamed.find((x) => x.from === v.id); return n ? [{ ...v, id: n.to }] : []; }), "first", "run-1");
  const count = (job: Step["job"], made: number, stopped: number): Step[] => (calls[job] ? [{ ...calls[job], job, made, stopped }] : []);
  const claims = data.requirements.length + data.ambiguities.length + data.deliverables.length + data.contradictions.length + data.decisions.filter((d) => d.state === "stated" || d.state === "unclear").length;
  // The judge said "answered" without real proof, or a moment had to be dropped because nothing proved it.
  const refused = tested ? tested.list.length - tested.kept.length + tested.verdicts.filter((v) => v.settled && tested.kept.some((c) => c.id === v.id) && decide({ source: request, replies: [] }, tested.list.find((c) => c.id === v.id)!, v).status === "open").length : 0;
  done.steps = [
    ...count("read", claims, brief.caught.length),
    ...(tested ? [...count("imagine", tested.made, Math.max(0, tested.made - tested.list.length)), ...count("test", tested.verdicts.length, refused)] : []),
  ];
  const settled = done.checks.filter((c) => c.status === "settled").length;
  tell({ type: "tested", settled, open: done.checks.length - settled });
  return done;
}

/** Says which quote in a reply belongs to which point. src/lib/reply.ts checks each one before the user sees it. */
export async function readReply(ai: AIProvider[], input: ReplyRequest, signal: AbortSignal, onCall?: (c: Call) => void): Promise<ReplyReading> {
  const schema = replyReadingSchema(input.open.map((p) => p.ref), input.settled.map((p) => p.ref), input.work.map((p) => p.ref));
  return (await generateFirst(ai, { tier: "reader", system: REPLY_SYSTEM, prompt: replyPrompt(input), schema, signal, onCall })).data;
}

/** Hindi for the client's page. The caller keeps only the lines that pass src/lib/hindi.ts. */
export async function toHindi(ai: AIProvider[], lines: string[], signal: AbortSignal, onCall?: (c: Call) => void): Promise<Record<string, string>> {
  const ids = lines.map((_, i) => `L${i + 1}`) as [string, ...string[]];
  const schema = z.object({ lines: z.array(z.object({ id: z.enum(ids), hindi: z.string() })) });
  const { data } = await generateFirst(ai, { tier: "reader", system: HINDI_SYSTEM, prompt: hindiPrompt(lines), schema, signal, onCall });
  return Object.fromEntries(data.lines.map((l) => [lines[ids.indexOf(l.id)], l.hindi]));
}
