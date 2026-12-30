/**
 * What both sides agreed on, and everything the client asks for after that.
 * A version is a frozen copy of the brief's lines. No AI writes or compares anything here,
 * and prices are only ever typed by the user.
 */
import { newId } from "./assemble";
import { openAssumptions } from "./assumptions";
import { DECISION } from "./decisions";
import { briefParts } from "./output";
import { openQuestions } from "./questions";
import { applyProposal } from "./reply";
import type { Brief, ChangeRequest, Line, Proposal, Version } from "./schema";
import { stems } from "./text";

export const GROUP_LABEL: Record<Line["group"], string> = {
  included: "What is included", limits: "Limits and facts", behaves: "How it behaves", decided: "What is decided", handover: "What is handed over",
  excluded: "What is not included", extra: "Extra work, priced separately", assumed: "Assumed until you say otherwise", open: "Still open",
};
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Every line of the brief as it is now, in the order the brief shows them. */
export function snapshot(b: Brief): Line[] {
  const p = briefParts(b);
  const line = (group: Line["group"], id: string, text: string, label = ""): Line => ({ id, group, label: clean(label), text: clean(text) });
  return [
    ...p.included.map((r) => line("included", r.id, r.text)),
    ...p.background.map((r) => line("limits", r.id, r.text)),
    ...p.behaves.map((c) => line("behaves", c.id, c.answer, `${c.scene} ${c.question}`)),
    ...p.decided.map((d) => line("decided", `dec-${d.id}`, d.answer, DECISION[d.id].label)),
    ...p.vague.map((a) => line("decided", a.id, a.answer, `“${a.phrase}” means`)),
    ...p.handover.map((d) => line("handover", d.id, d.text)),
    ...p.excluded.map((r) => line("excluded", r.id, r.text)),
    ...p.out.map((d) => line("excluded", d.id, d.text)),
    ...p.extra.map((x) => line("extra", x.id, x.text)),
    ...openAssumptions(b).map((a) => line("assumed", `dec-${a.decision}`, a.text, DECISION[a.decision].label)),
    // The client must see that the price of these is not settled.
    ...p.undecided.map((d) => line("open", d.id, `Is this part of the price? ${d.text}`)),
    ...openQuestions(b).map((q) => line("open", q.related.kind === "decision" ? `dec-${q.related.id}` : q.related.id || q.id, q.text)),
  ];
}

export interface LineChange { kind: "added" | "removed" | "changed"; now?: Line; was?: Line }
/** Line by line. A point that moved, for example from open to decided, counts as changed. */
export function diffLines(was: Line[], now: Line[]): LineChange[] {
  const old = new Map(was.map((l) => [l.id, l])), here = new Set(now.map((l) => l.id));
  return [
    ...now.flatMap((l): LineChange[] => { const w = old.get(l.id); return !w ? [{ kind: "added", now: l }] : w.text !== l.text || w.group !== l.group ? [{ kind: "changed", was: w, now: l }] : []; }),
    ...was.filter((l) => !here.has(l.id)).map((l): LineChange => ({ kind: "removed", was: l })),
  ];
}
/** One plain sentence for each change, for the client's page and the screen. */
export const tellChange = (c: LineChange) => {
  const name = (l: Line) => (l.label ? `${l.label}: ${l.text}` : l.text);
  if (c.kind === "added") return `New under “${GROUP_LABEL[c.now!.group]}”: ${name(c.now!)}`;
  if (c.kind === "removed") return `No longer listed: ${name(c.was!)}`;
  return c.was!.text === c.now!.text ? `Moved to “${GROUP_LABEL[c.now!.group]}”: ${name(c.now!)}` : `${c.now!.label || "Changed"}: ${c.now!.text} (before: ${c.was!.text})`;
};

export const latest = (b: Pick<Brief, "versions">) => b.versions.at(-1);
/** The last version the client said yes to. Later wishes are compared with this one. */
export const baseline = (b: Pick<Brief, "versions">) => b.versions.findLast((v) => v.state === "agreed");
/** Lines that a later reply put in doubt. Nobody should agree to them before the user has looked. */
export const doubtful = (b: Brief) => b.deliverables.filter((d) => d.flag && d.text.trim() && d.terms !== "out");
/** What changed since the client last agreed. */
export const sinceAgreed = (b: Brief) => { const v = baseline(b); return v ? diffLines(v.lines, snapshot(b)) : []; };

/** Freezes the brief. A version nobody has answered is replaced, so the numbers count only what a client really answered. */
export function saveVersion(b: Brief, price: string): Brief {
  const kept = b.versions.filter((v) => v.state !== "draft");
  const v: Version = { id: newId("ver"), n: (kept.at(-1)?.n ?? 0) + 1, at: new Date().toISOString(), price: clean(price).slice(0, 80), lines: snapshot(b), state: "draft", by: "", how: "", answeredAt: "", note: "", share: null };
  return { ...b, versions: [...kept, v] };
}
export const setVersion = (b: Brief, id: string, p: Partial<Version>): Brief => ({ ...b, versions: b.versions.map((v) => (v.id === id ? { ...v, ...p } : v)) });
/** What the client answered, taken over exactly once. */
export function recordAnswer(b: Brief, id: string, a: { ok: boolean; name: string; note: string; at: string; how: Version["how"] }): Brief {
  return b.versions.find((v) => v.id === id)?.state === "draft" ? setVersion(b, id, { state: a.ok ? "agreed" : "issue", by: clean(a.name), note: a.note.trim(), how: a.how, answeredAt: a.at, share: null }) : b;
}

/* ---------- A wish that comes after the agreement ---------- */

export type Verdict = ChangeRequest["verdict"];
export const VERDICT: Record<Verdict, string> = {
  changes: "Changes something you both agreed", excluded: "You both agreed this is not included", extra: "Agreed as extra work",
  similar: "May already be included. Compare the two lines", outside: "Not in the agreed version",
};
/** Words found in almost every project say nothing about whether two lines mean the same thing. */
const COMMON = new Set(stems("a an the and or of to in on at for from with by as is are be it this that we you they our your their i my me us he she want wants need needs would like please also add adds added new more another extra can could should will must have has not no page pages site website app shop online customer customers client user users people make include included feature features show shows let allow"));
const topic = (s: string) => new Set(stems(s).filter((x) => x.length > 2 && !COMMON.has(x)));
const near = (x: string, y: string) => x === y || (x.length > 4 && y.length > 4 && (x.startsWith(y) || y.startsWith(x)));
function alike(a: string, b: string): boolean {
  const [x, y] = [topic(a), topic(b)];
  const small = Math.min(x.size, y.size), shared = [...x].filter((s) => [...y].some((t) => near(s, t))).length;
  return small > 0 && (shared >= 2 ? shared / small >= 0.5 : shared === 1 && small === 1);
}

/** Compares one point of a reply with the agreed version, by code. The line it found is always shown, and the user decides. */
export function compare(b: Brief, p: Proposal): { verdict: Verdict; line: Line | null } | null {
  const v = baseline(b);
  if (!v || p.kind === "answer") return null;
  if (p.kind === "change") {
    const ids = p.targets.map((t) => (t.kind === "decision" ? `dec-${t.id}` : t.id));
    const line = v.lines.find((l) => ids.includes(l.id) && l.group !== "open");
    if (line) return { verdict: "changes", line };
  }
  const words = p.text || p.evidence.quote;
  const find = (...groups: Line["group"][]) => v.lines.find((l) => groups.includes(l.group) && alike(words, l.group === "behaves" ? `${l.label} ${l.text}` : l.text)) ?? null;
  const out = find("excluded"), extra = out ? null : find("extra"), same = out || extra ? null : find("included", "handover", "behaves", "decided");
  return out ? { verdict: "excluded", line: out } : extra ? { verdict: "extra", line: extra } : same ? { verdict: "similar", line: same } : { verdict: "outside", line: null };
}

export type Choice = ChangeRequest["choice"];
export const CHOICE: Record<Choice, string> = { included: "Part of the agreed price", extra: "Extra work", later: "Not now" };
/** The user's decision about a late wish. Extra work is listed apart, so it never slips into the agreed price. */
export function decideRequest(b: Brief, p: Proposal, choice: Choice, price = "", time = ""): Brief {
  const found = compare(b, p), v = baseline(b);
  if (!found || !v || p.state !== "open") return b;
  const request: ChangeRequest = {
    id: newId("chg"), at: new Date().toISOString(), version: v.n, reply: p.evidence.msg ?? "", kind: p.kind === "new" ? "new" : "change", text: clean(p.text || p.evidence.quote), quote: p.evidence.quote,
    verdict: found.verdict, line: found.line ? `${found.line.label ? `${found.line.label}: ` : ""}${found.line.text}` : "", choice, price: choice === "extra" ? clean(price).slice(0, 80) : "", time: choice === "extra" ? clean(time).slice(0, 80) : "",
  };
  const known = new Set(b.requirements.map((r) => r.id));
  const after = choice === "later"
    ? { ...b, replies: b.replies.map((r) => ({ ...r, proposals: r.proposals.map((x) => (x.id === p.id ? { ...x, state: "skipped" as const } : x)) })) }
    : applyProposal(b, p).brief;
  const requirements = choice === "extra" && p.kind === "new" ? after.requirements.map((r) => (known.has(r.id) ? r : { ...r, extra: true })) : after.requirements;
  return { ...after, requirements, requests: [...b.requests, request] };
}
const cost = (r: ChangeRequest) => [r.price, r.time].filter(Boolean).join(", ");
export const requestLine = (r: ChangeRequest) => `${r.text.replace(/[.!]$/, "")}${r.choice === "extra" && cost(r) ? ` (${cost(r)})` : ""}`;

/** A short message about everything decided since the agreement. The user sends it. */
export function changeNote(b: Brief): string {
  const v = baseline(b);
  const mine = v ? b.requests.filter((r) => r.version === v.n) : [];
  if (!v || !mine.length) return "";
  const day = new Date(v.answeredAt || v.at).toLocaleDateString("en-IN", { day: "numeric", month: "long" });
  const part = (choice: Choice, title: string) => { const l = mine.filter((r) => r.choice === choice); return l.length ? [`${title}\n${l.map((r) => `- ${requestLine(r)}`).join("\n")}`] : []; };
  return [`Hi, thanks for your message. I compared it with version ${v.n}, which we agreed on ${day}.`, ...part("included", "Part of the agreed price:"), ...part("extra", "Extra work, on top of the agreed price:"), ...part("later", "Not planned for now:"),
    mine.some((r) => r.choice === "extra") ? "Please say yes to the extra work before I start on it. Thank you!" : "Please tell me if you see this differently. Thank you!"].join("\n\n");
}
