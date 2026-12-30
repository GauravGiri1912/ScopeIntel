/** Everything the user can copy. Filled from checked data by fixed templates. No AI writes here. */
import { openAssumptions } from "./assumptions";
import { readiness, settledCount } from "./readiness";
import { kindLabel } from "./situations";
import { DECISION } from "./decisions";
import { overlaps } from "./text";
import { firstQuestions, isAnswered, openQuestions } from "./questions";
import { isSeen, toReview } from "./review";
import type { Brief, Evidence, Origin, Requirement } from "./schema";

export const CATEGORY_LABEL: Record<Requirement["category"], string> = {
  functional: "Feature", non_functional: "Quality", constraint: "Limit", stakeholder: "People", technical: "Technical", exclusion: "Not wanted",
};
export const PRIORITY_LABEL = { high: "High", medium: "Medium", low: "Low" } as const;
const MARK: Record<Origin, string> = { client: "", edited: " [edited by you]", user: " [added by you]" };
const dot = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const MAX_TOLD = 7;

/** The brief may say "the client" or "I", but this message is for the client, so quote their own words instead. */
const forClient = (r: Requirement) => (/\b(?:clients?|I|we|we’ll|our|us|my|me)\b/i.test(r.text) && r.evidence ? `“${r.evidence.quote.replace(/\s+/g, " ").replace(/[.!]$/, "")}”` : dot(r.text));

/** The Read-Back: one message for the client, in three parts. */
export function readBack(b: Brief): string {
  const told = b.requirements.filter((r) => r.status === "confirmed" && r.text.trim());
  const assume = openAssumptions(b);
  const ask = firstQuestions(b);
  const last = b.replies.at(-1);
  const noted = last ? b.history.filter((h) => h.reply === last.id) : [];
  const parts = [noted.length ? "Hi, thanks for your reply. We have updated our notes." : "Hi, thanks for your message. Before we start, we want to check that we understood you correctly."];
  if (noted.length) {
    parts.push(["From your reply we noted:", ...noted.map((h) => h.kind === "answer" && h.after !== h.evidence.quote.replace(/\s+/g, " ").replace(/[.!]$/, "") ? `- Agreed: ${dot(h.after)}` : `- ${h.kind === "new" ? "New" : h.kind === "change" ? "Changed" : "Answered"}: “${h.evidence.quote.replace(/\s+/g, " ").replace(/[.!]$/, "")}”${h.kind === "change" && h.before ? `, instead of “${h.before.replace(/\s+/g, " ").replace(/[.!]$/, "")}”` : ""}`)].join("\n"));
  } else if (told.length) {
    parts.push(["You told us:", ...told.slice(0, MAX_TOLD).map((r) => `- ${forClient(r)}`), ...(told.length > MAX_TOLD ? [`- And ${told.length - MAX_TOLD} more ${told.length - MAX_TOLD === 1 ? "point" : "points"}, listed in the full brief.`] : [])].join("\n"));
  }
  if (assume.length) parts.push(["We would normally assume the following, so please correct us:", ...assume.map((s) => `- ${dot(s.text)}`)].join("\n"));
  if (ask.length) parts.push(["Only you can decide:", ...ask.map((q, i) => `${i + 1}. ${q.text.trim()}${q.options.length ? `\n   For example: ${q.options.join(" / ")}` : ""}`)].join("\n"));
  parts.push(assume.length || ask.length || !noted.length ? "Until you reply, we will treat the open points as “to be confirmed”. Thank you!" : "We have no more questions for now. Please tell us if anything above is wrong. Thank you!");
  return parts.join("\n\n");
}
export const messageOf = (b: Brief) => b.message ?? readBack(b);

/** Extra work with the price and time the user typed. */
const requestText = (b: Brief, r: Requirement) => {
  const q = b.requests.find((x) => x.choice === "extra" && x.quote === r.evidence?.quote && x.reply === (r.evidence?.msg ?? ""));
  const cost = [q?.price, q?.time].filter(Boolean).join(", ");
  return cost ? `${r.text.replace(/[.!]$/, "")} (${cost})` : r.text;
};

/** What the brief lists where. Budgets, dates and facts about the client are never shown as things to build. */
export function briefParts(b: Brief) {
  const lines = b.requirements.filter((r) => r.status === "confirmed" && r.text.trim());
  const decided = b.decisions.filter((d) => d.status === "confirmed"), work = b.deliverables.filter((d) => d.text.trim());
  const same = (r: Requirement) => decided.some((d) => d.evidence && r.evidence && d.evidence.msg === r.evidence.msg && overlaps(d.evidence, r.evidence));
  const settled = (id: "budget" | "deadline", r: Requirement, words: RegExp) => decided.some((d) => d.id === id) && words.test(r.text);
  const limit = (r: Requirement) => r.category === "constraint" || r.category === "stakeholder";
  const included = lines.filter((r) => !r.extra && !limit(r) && r.category !== "exclusion");
  return {
    included,
    // A budget, a date or a person that is already listed as decided is not repeated.
    background: lines.filter((r) => !r.extra && limit(r) && !same(r) && !settled("budget", r, /\bbudget\b/i) && !settled("deadline", r, /\b(?:ready|launch\w*|deadline|live)\b/i)),
    excluded: lines.filter((r) => !r.extra && r.category === "exclusion"),
    /** Meanings that no decision repeats. */
    vague: b.ambiguities.filter((a) => a.answer.trim() && !decided.some((d) => d.evidence && a.answeredBy && d.evidence.msg === a.answeredBy.msg && overlaps(d.evidence, a.answeredBy))),
    handover: work.filter((d) => (d.basis === "suggested" ? d.terms === "in" : !d.terms || d.terms === "in")),
    /** Work the client did not mention, and nobody has decided about. */
    undecided: work.filter((d) => d.basis === "suggested" && !d.terms),
    out: work.filter((d) => d.terms === "out"),
    extra: [...lines.filter((r) => r.extra).map((r) => ({ id: r.id, text: requestText(b, r) })), ...work.filter((d) => d.terms === "extra").map((d) => ({ id: d.id, text: d.text }))],
    // Features and pages are listed as included with the same words, so they are not said twice.
    decided: decided.filter((d) => !((d.id === "features" || d.id === "pages") && included.some((r) => r.evidence && d.evidence && r.evidence.msg === d.evidence.msg && overlaps(r.evidence, d.evidence)))),
    behaves: b.checks.filter(isSeen),
  };
}

export const SECTION_IDS = ["requirements", "checks", "ambiguities", "decisions", "contradictions", "deliverables", "questions", "assumptions", "changes", "source"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/** "reply 1", "reply 2": how a quote from a reply is labelled. */
export const replyName = (b: Brief, msg: string) => `reply ${b.replies.findIndex((r) => r.id === msg) + 1}`;

export function sectionText(b: Brief, id: SectionId): string {
  const lines: string[] = [];
  const quote = (e: Evidence | null) => (e ? `\n  Client's words${e.msg ? `, ${replyName(b, e.msg)}` : ""}: “${e.quote.replace(/\s+/g, " ")}”` : "");
  switch (id) {
    case "requirements": {
      const group = (status: Requirement["status"], title: string) => {
        const items = b.requirements.filter((r) => r.status === status && r.text.trim());
        if (items.length) lines.push(`### ${title}`, ...items.map((r) => `- (${CATEGORY_LABEL[r.category]}) ${r.text}${MARK[r.origin]}${quote(r.evidence)}${status === "unclear" && r.note ? `\n  Why unclear: ${r.note}` : ""}`), "");
      };
      group("confirmed", "Confirmed");
      group("unclear", "Unclear");
      break;
    }
    case "checks": {
      const group = (status: "settled" | "open", title: string) => {
        const items = b.checks.filter((c) => (status === "settled" ? isSeen(c) : c.status === "open"));
        if (items.length) lines.push(`### ${title}`, ...items.map((c) => `- ${c.scene} ${c.question}${status === "settled" ? `\n  Answer: ${c.answer}${c.by === "user" ? " [answer added by you]" : quote(c.evidence)}` : `\n  To be confirmed. If nobody asks: ${c.risk || "both sides may expect something different."}`} (${kindLabel(c.kind)})`), "");
      };
      group("settled", "Settled");
      group("open", "Still open");
      break;
    }
    case "ambiguities":
      for (const a of b.ambiguities) lines.push(`- “${a.phrase}”${MARK[a.origin]}: ${a.explanation}\n  ${a.answer.trim() ? `Meaning: ${a.answer}${a.answeredBy ? ` (client, ${replyName(b, a.answeredBy.msg ?? "")})` : " [answer added by you]"}` : `Why it matters: ${a.why}`}`);
      break;
    case "decisions":
      for (const d of b.decisions.filter((x) => x.status !== "not_needed"))
        lines.push(`- ${DECISION[d.id].label}: ${d.status === "confirmed" ? `${d.answer}${d.origin === "client" ? (d.evidence?.msg ? ` (client, ${replyName(b, d.evidence.msg)})` : "") : " [answer added by you]"}` : `To be confirmed${d.status === "unclear" && d.evidence ? ` (mentioned as “${d.evidence.quote.replace(/\s+/g, " ")}”)` : ""}`}`);
      break;
    case "contradictions":
      for (const c of b.contradictions) lines.push(`- ${c.summary}\n  “${c.a.quote}”\n  “${c.b.quote}”\n  ${c.resolution.trim() ? `${c.resolvedBy ? `Resolved by the client, ${replyName(b, c.resolvedBy.msg ?? "")}` : "Resolved by you"}: ${c.resolution}` : "To be confirmed"}`);
      break;
    case "deliverables": {
      const group = (basis: string[], title: string) => {
        const items = b.deliverables.filter((d) => basis.includes(d.basis) && d.text.trim() && d.terms !== "out" && d.terms !== "extra");
        if (items.length) lines.push(`### ${title}`, ...items.map((d) => `- [${d.done ? "x" : " "}] ${d.text} (${PRIORITY_LABEL[d.priority]} priority)${d.basis === "user" ? " [added by you]" : ""}${d.flag ? `\n  Check: ${d.flag}` : ""}`), "");
      };
      group(["requested"], "Asked for by the client");
      group(["user"], "Added by you");
      group(["suggested"], "Suggested work, not requested");
      const { out, extra } = briefParts(b);
      if (out.length) lines.push("### Not included", ...out.map((d) => `- ${d.text}`), "");
      if (extra.length) lines.push("### Extra work, priced separately", ...extra.map((x) => `- ${x.text}`), "");
      break;
    }
    case "questions":
      openQuestions(b).forEach((q, i) => lines.push(`${i + 1}. ${q.text}\n   Why: ${q.why} (${PRIORITY_LABEL[q.priority]} priority)`));
      b.questions.filter((q) => isAnswered(b, q)).forEach((q) => lines.push(`- Answered: ${q.text}${q.answer.trim() ? ` ${q.answer}` : ""}`));
      break;
    case "assumptions":
      for (const s of openAssumptions(b)) lines.push(`- ${DECISION[s.decision].label}: ${s.text} To be confirmed.`);
      break;
    case "changes":
      for (const h of b.history) lines.push(`- ${replyName(b, h.reply)}, ${h.at.slice(0, 10)}. ${h.kind === "new" ? "New request" : `${h.kind === "change" ? "Changed" : "Answered"}: ${h.label}`}\n  ${h.before ? `Before: ${h.before}\n  Now: ` : ""}${h.after}${h.effects.map((e) => `\n  Also: ${e}`).join("")}`);
      break;
    case "source":
      lines.push(b.source, ...b.replies.map((r, i) => `\n### Client's reply ${i + 1} (${r.at.slice(0, 10)})\n\n${r.text}`));
  }
  return lines.join("\n").trim();
}

const TITLES: Record<SectionId, string> = {
  requirements: "Requirements", checks: "Everyday situations", ambiguities: "Vague wording", decisions: "Key decisions", contradictions: "Contradictions",
  deliverables: "Deliverables", questions: "Questions for the client", assumptions: "Assumptions to check with the client", changes: "What changed after the client replied", source: "Original request",
};

export function briefText(b: Brief): string {
  const { settled, total } = settledCount(b);
  const ready = readiness(b);
  const head = `# ${b.title}\n\n${b.sample ? `Sample project. The AI results were recorded on ${b.sample.recorded}, and our team wrote the client’s words.\n\n` : ""}**${ready.title}.** ${ready.detail}\n\n${settled} of ${total} key decisions settled. “Confirmed” means the client wrote it. This brief is not a contract.`;
  const body = SECTION_IDS.map((id) => [TITLES[id], sectionText(b, id)] as const).filter(([, t]) => t).map(([t, x]) => `## ${t}\n\n${x}`);
  const { cards, checks } = toReview(b);
  const waiting = [...cards.map((p) => p.evidence.quote), ...checks.map((c) => `${c.scene} ${c.evidence!.quote}`)];
  const review = waiting.length ? ["## Not reviewed yet\n\nThe client wrote this, and it is not part of this brief until you accept it:\n\n" + waiting.map((w) => `- “${w.replace(/\s+/g, " ")}”`).join("\n")] : [];
  return [head, ...review, ...body].join("\n\n") + "\n";
}

/** The lines that protect a price: what is not included, what is assumed and what is open. Empty when there is nothing to say. */
export function offerConditions(b: Brief): string {
  const assumed = openAssumptions(b), open = openQuestions(b), { excluded, out, extra } = briefParts(b);
  const parts: string[] = [];
  const no = [...excluded, ...out];
  if (no.length) parts.push(["Not included in this price:", ...no.map((x) => `- ${dot(x.text)}`)].join("\n"));
  if (extra.length) parts.push(["Extra work, priced separately:", ...extra.map((x) => `- ${dot(x.text)}`)].join("\n"));
  if (assumed.length) parts.push(["This price assumes:", ...assumed.map((a) => `- ${dot(a.text)}`)].join("\n"));
  if (open.length) parts.push([`${assumed.length ? "These points are" : "This price is given while these points are"} not decided yet. If an answer adds work, the price or the date can change:`, ...open.map((q) => `- ${q.text.trim()}`)].join("\n"));
  return parts.join("\n\n");
}

/** Where the project stood after the first message, and where it stands now. */
export function beforeAfter(b: Brief) {
  const first = b.runs[0];
  if (!b.replies.length || !first?.results.length) return null;
  const count = (kind: Brief["history"][number]["kind"]) => b.history.filter((h) => h.kind === kind).length;
  return { before: first.results.filter((r) => r.status === "settled").length, total: first.results.length, now: b.checks.filter((c) => c.status === "settled").length, totalNow: b.checks.length, answers: count("answer"), changes: count("change"), requests: count("new") };
}

/** What the client's page asks, numbered. Saved with the reply, so every answer can be read next to its question. */
export const linkText = (questions: { text: string; options: string[] }[], assumptions: string[]) =>
  [...questions.map((q, i) => `${i + 1}. ${q.text}${q.options.length ? `\n   For example: ${q.options.join(" / ")}` : ""}`), ...assumptions.map((a, i) => `${questions.length + i + 1}. We would normally assume: ${a} Is that right?`)].join("\n");
