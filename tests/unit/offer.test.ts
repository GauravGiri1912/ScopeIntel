import { describe, expect, it } from "vitest";
import { applyProposal } from "@/lib/reply";
import { beforeAfter, offerConditions } from "@/lib/output";
import { openQuestions } from "@/lib/questions";
import { sampleProject } from "@/lib/sample";
import type { Brief } from "@/lib/schema";

const acceptAll = (b: Brief) => b.replies.flatMap((r) => r.proposals).reduce((x, p) => applyProposal(x, p).brief, b);

describe("conditions for the offer", () => {
  it("names every assumption and every open point, and adds nothing else", async () => {
    const b = await sampleProject();
    const text = offerConditions(b);
    for (const a of b.assumptions.filter((x) => x.include)) expect(text).toContain(a.text);
    for (const q of openQuestions(b)) expect(text).toContain(q.text);
    const lines = text.split("\n").filter((l) => l.startsWith("- "));
    expect(lines).toHaveLength(b.assumptions.filter((x) => x.include).length + openQuestions(b).length);
  });
  it("leaves out a guess the user switched off", async () => {
    const b = await sampleProject();
    const off = { ...b, assumptions: b.assumptions.map((a, i) => (i === 0 ? { ...a, include: false } : a)) };
    expect(offerConditions(off)).not.toContain(b.assumptions[0].text);
  });
  it("gets shorter once the client's answers are accepted", async () => {
    const b = await sampleProject(true);
    expect(offerConditions(acceptAll(b)).length).toBeLessThan(offerConditions(await sampleProject()).length);
  });
  it("is empty when nothing is open", async () => {
    const b = await sampleProject();
    expect(offerConditions({ ...b, questions: [], assumptions: [] })).toBe("");
  });
});

describe("before and after", () => {
  it("shows nothing before the first reply", async () => { expect(beforeAfter(await sampleProject())).toBeNull(); });
  it("compares the first run with the state now, and counts only accepted points", async () => {
    const b = await sampleProject(true);
    const first = b.runs[0].results.filter((r) => r.status === "settled").length;
    expect(beforeAfter(b)).toMatchObject({ before: first, total: b.runs[0].results.length, answers: 0, changes: 0, requests: 0 });
    const c = beforeAfter(acceptAll(b))!;
    expect(c.now).toBe(acceptAll(b).checks.filter((x) => x.status === "settled").length);
    expect(c.changes).toBe(1);
    expect(c.requests).toBe(1);
    expect(c.answers).toBeGreaterThan(0);
  });
});
