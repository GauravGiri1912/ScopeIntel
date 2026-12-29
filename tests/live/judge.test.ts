/**
 * Does the shipped judge, with the code that checks its quotes, tell answered questions from open ones?
 * 40 questions about 8 short client messages. The messages and the labels were written by the team with AI help,
 * before this judge was tested on them. They are not real client messages.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { getProviders } from "@/lib/ai";
import { judge } from "@/lib/ai/pipeline";
import type { Check } from "@/lib/schema";
import { decide } from "@/lib/situations";

const SET = JSON.parse(readFileSync("tests/live/judge.json", "utf8")) as { id: string; message: string; questions: { question: string; options: string[]; answer: string | null }[] }[];
const rows: { message: string; question: string; label: string | null; status: string; answer: string; quote: string; note: string }[] = [];

describe("judge on 40 labelled questions", () => {
  // One call each, with a pause, to stay inside the free limit.
  it.each(SET)("$id", async ({ id, message, questions }) => {
    const checks = questions.map((q, i): Check => ({ id: `s${i + 1}`, kind: "own", scene: "", question: q.question, options: q.options, risk: "", status: "open", answer: "", evidence: null, note: "", by: "client" }));
    const verdicts = await judge(getProviders(), { request: message, replies: [], checks }, AbortSignal.timeout(100_000));
    checks.forEach((c, i) => {
      const d = decide({ source: message, replies: [] }, c, verdicts.find((v) => v.id === c.id));
      if (d.evidence) expect(message.slice(d.evidence.start, d.evidence.end)).toBe(d.evidence.quote);
      rows.push({ message: id, question: c.question, label: questions[i].answer, status: d.status, answer: d.answer, quote: d.evidence?.quote ?? "", note: d.note });
    });
    await new Promise((r) => setTimeout(r, 4_000));
  }, 110_000);

  afterAll(() => {
    const open = rows.filter((r) => r.label === null), answered = rows.filter((r) => r.label !== null);
    const summary = {
      date: new Date().toISOString().slice(0, 10), questions: rows.length,
      gapsFound: `${open.filter((r) => r.status === "open").length} of ${open.length}`,
      gapsMissed: open.filter((r) => r.status === "settled"),
      answersFound: `${answered.filter((r) => r.status === "settled").length} of ${answered.length}`,
      askedAgain: answered.filter((r) => r.status === "open"),
    };
    mkdirSync(".data/live", { recursive: true });
    writeFileSync(".data/live/judge.json", JSON.stringify({ summary, rows }, null, 1));
    console.log(JSON.stringify(summary, null, 1));
    console.log(answered.map((r) => `${r.label}  <=  ${r.answer}`).join("\n"));
  });
});
