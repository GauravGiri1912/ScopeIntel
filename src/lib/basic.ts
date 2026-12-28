/** Basic mode: a reading made by rules alone, so the tool stays useful when no AI is available. */
import { assembleBrief } from "./assemble";
import { commonAssumptions } from "./blindspots";
import { openDecisions } from "./assemble";
import { DECISIONS } from "./decisions";
import { findHedge, findVague, INSTRUCTION_LIKE, isNegative } from "./lexicon";
import type { Brief, Reading } from "./schema";
import { clauses, sentences, slice } from "./text";

const DIRECTIVE = /\b(?:need|needs|want|wants|must|should|require[sd]?|have to|has to|looking for|would like|we'?d like|build|create|make|include|add|allow|redo|redesign)\b|\bwe(?:'ll| will)\b/i;

function categorise(text: string): Reading["requirements"][number]["category"] {
  if (isNegative(text)) return "exclusion";
  if (/\b(?:budget|before|by \w+ \d|deadline|within|rupees|dollars|must (?:use|stay|not))\b|[$€£₹]/i.test(text)) return "constraint";
  if (/\b(?:react|next\.?js|node|wordpress|shopify|postgres\w*|mysql|api|aws|python|hosting|domain)\b/i.test(text)) return "technical";
  if (/\b(?:fast|secure|scal\w+|uptime|load|seconds|accessible|concurrent)\b/i.test(text)) return "non_functional";
  if (/\bwe(?:'ll| will)\b/i.test(text)) return "stakeholder";
  return "functional";
}

export function basicBrief(source: string): Brief {
  const reading: Reading = { title: "", requirements: [], ambiguities: [], decisions: [], contradictions: [], deliverables: [], suggestions: [] };
  const sents = sentences(source).filter((s) => !INSTRUCTION_LIKE.test(slice(source, s)));

  for (const s of sents) {
    const text = slice(source, s).replace(/[.!]+$/, "");
    if (DIRECTIVE.test(text) || isNegative(text) || /\bbudget\b/i.test(text)) reading.requirements.push({ text, quote: text, category: categorise(text) });
  }

  const parts = sents.flatMap((s) => clauses(source, s).map((c) => ({ text: slice(source, c), sentence: slice(source, s) })));
  for (const d of DECISIONS) {
    const hits = parts.filter((p) => d.keywords.test(p.text));
    const firm = hits.find((p) => !findHedge(p.text, p.sentence) && !findVague(p.text, p.sentence).length);
    const best = firm ?? hits[0];
    const about = /\b(?:website|site|app|shop|store|portal|platform|page)\b/i.test(source);
    const needed = d.always || !!best || (about && ["pages", "content", "style", "hosting", "upkeep"].includes(d.id)) || (d.id === "payment" && /\b(?:order|sell|shop|store|buy|book)\w*\b/i.test(source));
    // Keywords show that a topic is mentioned, not that it is settled. Only dates, prices and page names count as answers.
    const concrete = !!best && ({
      deadline: /\d/, budget: /\d/, pages: /\bpages?\b.*,|,.*\bpages?\b|\bone-page\b|\d+[- ]page/i,
      features: /\b(?:able to|can|allow|sell|order|book|track|manage)\b/i, platform: /./, payment: /\b(?:card|upi|cash|online|pickup|collection|no )\b/i,
      revisions: /\d|one|two|three/i, integrations: /./, security: /./, performance: /\d/, approver: /./, done: /./,
    } as Record<string, RegExp>)[d.id]?.test(d.id === "pages" ? best.sentence : best.text);
    reading.decisions.push({ id: d.id, state: !needed ? "not_needed" : !best ? "absent" : firm && concrete ? "stated" : "unclear", quote: best?.text ?? "", question: "", reason: best ? "Mentioned, but not fully settled." : "" });
  }
  reading.deliverables = reading.requirements
    .filter((r) => r.category === "functional").map((r) => ({ text: r.text, quote: r.quote, category: "build" as const, priority: "high" as const }));
  const first = sents[0] ? slice(source, sents.find((s) => DIRECTIVE.test(slice(source, s))) ?? sents[0]) : "";
  reading.title = first.replace(/^(?:hi|hello|hey)[^a-z]*/i, "").split(/\s+/).slice(0, 8).join(" ").replace(/[.,!?]+$/, "");

  const brief = assembleBrief(source, reading, { engine: "basic", model: "" });
  // In Basic mode the "claims" are the client's own sentences, so a list of catches would mislead.
  return { ...brief, caught: [], blindSpots: commonAssumptions(openDecisions(brief)), blindSpotSource: "fixed" };
}
