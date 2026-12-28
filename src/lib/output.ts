/** Everything the user can copy. Filled from checked data by fixed templates. No AI writes here. */
import { settledCount } from "./blindspots";
import { DECISION } from "./decisions";
import { firstQuestions, isAnswered, openQuestions } from "./questions";
import type { Brief, Origin, Requirement } from "./schema";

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
  const assume = b.blindSpots.filter((s) => s.kind === "shared" && s.include && s.assumption.trim() && !b.decisions.some((d) => d.id === s.decision && d.status === "confirmed"));
  const ask = firstQuestions(b);
  const parts = ["Hi, thanks for your message. Before we start, we want to check that we understood you correctly."];
  if (told.length) {
    parts.push(["You told us:", ...told.slice(0, MAX_TOLD).map((r) => `- ${forClient(r)}`), ...(told.length > MAX_TOLD ? [`- And ${told.length - MAX_TOLD} more points, listed in the full brief.`] : [])].join("\n"));
  }
  if (assume.length) parts.push(["We would normally assume the following, so please correct us:", ...assume.map((s) => `- ${dot(s.assumption)}`)].join("\n"));
  if (ask.length) parts.push(["Only you can decide:", ...ask.map((q, i) => `${i + 1}. ${q.text.trim()}`)].join("\n"));
  parts.push("Until you reply, we will treat the open points as “to be confirmed”. Thank you!");
  return parts.join("\n\n");
}
export const messageOf = (b: Brief) => b.message ?? readBack(b);

export const SECTION_IDS = ["requirements", "ambiguities", "decisions", "contradictions", "deliverables", "questions", "assumptions", "source"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export function sectionText(b: Brief, id: SectionId): string {
  const lines: string[] = [];
  const quote = (e: { quote: string } | null) => (e ? `\n  Client's words: “${e.quote.replace(/\s+/g, " ")}”` : "");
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
    case "ambiguities":
      for (const a of b.ambiguities) lines.push(`- “${a.phrase}”${MARK[a.origin]}: ${a.explanation}\n  Why it matters: ${a.why}`);
      break;
    case "decisions":
      for (const d of b.decisions.filter((x) => x.status !== "not_needed"))
        lines.push(`- ${DECISION[d.id].label}: ${d.status === "confirmed" ? `${d.answer}${d.origin === "client" ? "" : " [answer added by you]"}` : `To be confirmed${d.status === "unclear" && d.evidence ? ` (mentioned as “${d.evidence.quote.replace(/\s+/g, " ")}”)` : ""}`}`);
      break;
    case "contradictions":
      for (const c of b.contradictions) lines.push(`- ${c.summary}\n  “${c.a.quote}”\n  “${c.b.quote}”\n  ${c.resolution.trim() ? `Resolved by you: ${c.resolution}` : "To be confirmed"}`);
      break;
    case "deliverables": {
      const group = (basis: string[], title: string) => {
        const items = b.deliverables.filter((d) => basis.includes(d.basis) && d.text.trim());
        if (items.length) lines.push(`### ${title}`, ...items.map((d) => `- [${d.done ? "x" : " "}] ${d.text} (${PRIORITY_LABEL[d.priority]} priority)${d.basis === "user" ? " [added by you]" : ""}`), "");
      };
      group(["requested"], "Asked for by the client");
      group(["user"], "Added by you");
      group(["suggested"], "Suggested work, not requested");
      break;
    }
    case "questions":
      openQuestions(b).forEach((q, i) => lines.push(`${i + 1}. ${q.text}\n   Why: ${q.why} (${PRIORITY_LABEL[q.priority]} priority)`));
      b.questions.filter((q) => isAnswered(b, q)).forEach((q) => lines.push(`- Answered: ${q.text}`));
      break;
    case "assumptions":
      for (const s of b.blindSpots.filter((x) => x.kind === "shared" && x.assumption.trim())) lines.push(`- ${DECISION[s.decision].label}: ${s.assumption} To be confirmed.`);
      break;
    case "source":
      lines.push(b.source);
  }
  return lines.join("\n").trim();
}

const TITLES: Record<SectionId, string> = {
  requirements: "Requirements", ambiguities: "Vague wording", decisions: "Key decisions", contradictions: "Contradictions",
  deliverables: "Deliverables", questions: "Questions for the client", assumptions: "Assumptions to check with the client", source: "Original request",
};

export function briefText(b: Brief): string {
  const { settled, total } = settledCount(b);
  const head = `# ${b.title}\n\n${settled} of ${total} key decisions settled. “Confirmed” means the client wrote it. This brief is not a contract.`;
  const body = SECTION_IDS.map((id) => [TITLES[id], sectionText(b, id)] as const).filter(([, t]) => t).map(([t, x]) => `## ${t}\n\n${x}`);
  return [head, ...body].join("\n\n") + "\n";
}
