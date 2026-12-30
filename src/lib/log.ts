/** The user's own changes. Accepted points from the client have their own history, with the client's words. */
import { newId } from "./assemble";
import { DECISION } from "./decisions";
import type { Brief, OwnChange } from "./schema";

type Entry = Omit<OwnChange, "id" | "at">;
const MAX = 300;

/** What a person would call a decision. Typing a title, picking questions or ticking work off is not one. */
function changesBetween(a: Brief, b: Brief): Entry[] {
  const out: Entry[] = [];
  const add = (ref: string, what: string, before: string, after: string) => { if (before.trim() !== after.trim()) out.push({ ref, what, before: before.trim(), after: after.trim() }); };
  const now = new Map(b.requirements.map((r) => [r.id, r]));
  for (const r of a.requirements) {
    const n = now.get(r.id);
    if (!n) { if (r.text.trim()) add(r.id, "Removed a requirement", r.text, ""); continue; }
    add(r.id, r.text.trim() ? "Reworded a requirement" : "Added a requirement", r.text, n.text);
    if (r.status !== n.status) out.push({ ref: `${r.id}-status`, what: n.status === "confirmed" ? "Marked as settled" : "Marked as unclear", before: "", after: n.text });
  }
  for (const r of b.requirements) if (r.text.trim() && !a.requirements.some((x) => x.id === r.id)) add(r.id, "Added a requirement", "", r.text);
  for (const d of b.decisions) {
    const w = a.decisions.find((x) => x.id === d.id);
    if (!w) continue;
    add(`dec-${d.id}`, `Decided: ${DECISION[d.id].label}`, w.answer, d.answer);
    if (w.status !== d.status && d.status === "not_needed") out.push({ ref: `dec-${d.id}-need`, what: "Marked as not needed", before: "", after: DECISION[d.id].label });
  }
  for (const c of b.checks) { const w = a.checks.find((x) => x.id === c.id); if (w) add(c.id, `${c.scene} ${c.question}`, w.answer, c.answer); }
  for (const c of b.contradictions) { const w = a.contradictions.find((x) => x.id === c.id); if (w) add(c.id, c.summary, w.resolution, c.resolution); }
  for (const m of b.ambiguities) { const w = a.ambiguities.find((x) => x.id === m.id); if (w) add(m.id, `What “${m.phrase}” means`, w.answer, m.answer); }
  for (const s of b.assumptions) { const w = a.assumptions.find((x) => x.decision === s.decision); if (w) add(`guess-${s.decision}`, `Changed the guess about ${DECISION[s.decision].label.toLowerCase()}`, w.text, s.text); }
  const TERMS = { in: "Part of the price", out: "Not included", extra: "Extra work", "": "Not decided" } as const;
  for (const d of b.deliverables) {
    const w = a.deliverables.find((x) => x.id === d.id);
    if (w) add(d.id, "Reworded what you hand over", w.text, d.text);
    if (d.text.trim() && (w ? (w.terms ?? "") !== (d.terms ?? "") : !!d.terms)) add(`${d.id}-terms`, d.text, w ? TERMS[w.terms ?? ""] : "", TERMS[d.terms ?? ""]);
  }
  return out;
}

/** Adds the user's own changes to the log. Typing in one line counts as one change. */
export function logOwn(a: Brief, b: Brief, at = new Date().toISOString()): Brief {
  // A new reply, an accepted point, a test run or a sample is not something the user wrote.
  if (a.id !== b.id || a.replies !== b.replies || a.history.length !== b.history.length || a.runs !== b.runs || a.requests !== b.requests) return b;
  const found = changesBetween(a, b);
  if (!found.length) return b;
  const log = [...b.log];
  for (const e of found) {
    const last = log.at(-1);
    if (last?.ref === e.ref && Date.parse(at) - Date.parse(last.at) < 5 * 60_000) log[log.length - 1] = { ...last, after: e.after, at };
    else log.push({ id: newId("own"), at, ...e });
  }
  return { ...b, log: log.filter((x) => x.before !== x.after || !x.before).slice(-MAX) };
}
