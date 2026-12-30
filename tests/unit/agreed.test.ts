import { describe, expect, it } from "vitest";
import { baseline, changeNote, compare, decideRequest, diffLines, doubtful, latest, recordAnswer, saveVersion, sinceAgreed, snapshot } from "@/lib/agreed";
import { backupText, readBackup } from "@/lib/backup";
import { logOwn } from "@/lib/log";
import { briefParts, briefText, offerConditions } from "@/lib/output";
import { applyProposal, checkReply, replyPoints } from "@/lib/reply";
import { acceptCheck, toReview } from "@/lib/review";
import { sampleProject } from "@/lib/sample";
import { BriefSchema, type Brief } from "@/lib/schema";
import { copyOf } from "@/lib/store";

const reviewed = async () => {
  let b = await sampleProject(true);
  for (const p of toReview(b).cards) b = applyProposal(b, p).brief;
  for (const c of toReview(b).checks) b = acceptCheck(b, c.id);
  return b;
};
const yes = { ok: true, name: "Priya", note: "", at: "2026-12-30T10:00:00Z", how: "link" as const };
const agreed = async (change = (b: Brief) => b) => { const b = saveVersion(change(await reviewed()), "₹60,000"); return recordAnswer(b, latest(b)!.id, yes); };
/** A later message with one new wish or one change. */
function later(b: Brief, text: string, changes?: string) {
  const points = replyPoints(b);
  const r = checkReply(b, text, { answers: [], changes: changes ? [{ ref: points.settled.find((p) => p.target.id === changes)!.ref, quote: text }] : [], additions: changes ? [] : [{ text, quote: text, category: "functional" }] }, points, "ai");
  return { b: { ...b, replies: [...b.replies, r] }, p: r.proposals[0] };
}

describe("a version both sides agreed on", () => {
  it("keeps its lines when the brief changes, and lists what moved", async () => {
    const b = await agreed(), lines = structuredClone(baseline(b)!.lines);
    expect(sinceAgreed(b)).toEqual([]);
    const c = { ...b, requirements: b.requirements.map((r, i) => (i === 0 ? { ...r, text: "Something else" } : r)).slice(0, -1) };
    expect(baseline(c)!.lines).toEqual(lines);
    expect(sinceAgreed(c).map((x) => x.kind).sort()).toEqual(expect.arrayContaining(["changed", "removed"]));
  });
  it("counts only versions the client answered, and takes an answer once", async () => {
    let b = saveVersion(saveVersion(await reviewed(), "1"), "2");
    expect(b.versions.map((v) => [v.n, v.price])).toEqual([[1, "2"]]);
    expect(baseline(b)).toBeUndefined();
    b = recordAnswer(b, latest(b)!.id, { ...yes, ok: false, note: "No blog please" });
    expect(latest(b)).toMatchObject({ state: "issue", note: "No blog please", by: "Priya" });
    expect(recordAnswer(b, latest(b)!.id, yes)).toEqual(b);
    expect(latest(saveVersion(b, ""))!.n).toBe(2);
  });
  it("sees an open point that is decided later as moved, not as new", () => {
    expect(diffLines([{ id: "dec-budget", group: "open", label: "", text: "Which budget?" }], [{ id: "dec-budget", group: "decided", label: "Budget", text: "₹60,000" }]).map((x) => x.kind)).toEqual(["changed"]);
  });
  it("lists every line once", async () => { const ids = snapshot(await reviewed()).map((l) => l.id); expect(new Set(ids).size).toBe(ids.length); });
  it("shows the client work with no settled price as open, and says nothing twice", async () => {
    const lines = snapshot(await reviewed());
    expect(lines.find((l) => l.text.includes("Website design concepts"))).toMatchObject({ group: "open", text: expect.stringContaining("part of the price?") });
    expect(lines.filter((l) => l.id === "dec-features" || l.id === "dec-pages")).toEqual([]);
  });
  it("names the lines a later reply put in doubt, until they are checked or not included", async () => {
    const b = await reviewed(), list = doubtful(b);
    expect(list.map((d) => d.text).join()).toContain("before 14 March");
    expect(doubtful({ ...b, deliverables: b.deliverables.map((d) => ({ ...d, flag: "" })) })).toEqual([]);
    expect(doubtful({ ...b, deliverables: b.deliverables.map((d) => ({ ...d, terms: "out" as const })) })).toEqual([]);
  });
});

describe("a wish that comes after the agreement", () => {
  it("is not compared while nothing is agreed", async () => { const { b, p } = later(await reviewed(), "Add a loyalty points program."); expect(compare(b, p)).toBeNull(); });
  it("is outside the version, and as extra work it never joins what is included", async () => {
    const { b, p } = later(await agreed(), "Add a loyalty points program.");
    expect(compare(b, p)).toMatchObject({ verdict: "outside", line: null });
    const after = decideRequest(b, p, "extra", "₹8,000", "4 days");
    expect(briefParts(after).included.map((r) => r.text).join()).not.toMatch(/loyalty/i);
    expect(briefParts(after).extra.map((x) => x.text)).toEqual(["Add a loyalty points program (₹8,000, 4 days)"]);
    expect(briefText(after)).toContain("### Extra work, priced separately");
    expect(changeNote(after)).toContain("- Add a loyalty points program (₹8,000, 4 days)");
    expect(changeNote(after)).toContain("say yes to the extra work before I start");
    expect(sinceAgreed(after).some((x) => x.kind === "added" && x.now!.group === "extra")).toBe(true);
    expect(BriefSchema.safeParse(after).success).toBe(true);
  });
  it("can be part of the price, or wait, and is remembered either way", async () => {
    const { b, p } = later(await agreed(), "Add a loyalty points program.");
    expect(briefParts(decideRequest(b, p, "included")).included.map((r) => r.text).join()).toMatch(/loyalty/i);
    const wait = decideRequest(b, p, "later", "₹1");
    expect(wait.requirements).toEqual(b.requirements);
    expect(wait.requests).toMatchObject([{ choice: "later", price: "", verdict: "outside" }]);
    expect(toReview(wait).total).toBe(0);
    expect(decideRequest(wait, { ...p, state: "skipped" }, "extra").requests).toHaveLength(1);
  });
  it("names the agreed line it changes", async () => {
    const { b, p } = later(await agreed(), "The opening has moved to 2 April.", "deadline");
    const found = compare(b, p)!;
    expect(found.verdict).toBe("changes");
    expect(found.line!.text).toContain("20 March");
    expect(decideRequest(b, p, "extra", "₹2,000").requests[0].line).toContain("20 March");
  });
  it("recognises work both sides left out, extra work, and work that is already in", async () => {
    const b = await agreed((x) => ({ ...x, deliverables: [...x.deliverables, { ...x.deliverables[0], id: "o", text: "Product photography", basis: "user" as const, evidence: null, terms: "out" as const }, { ...x.deliverables[0], id: "e", text: "Weekly newsletter design", basis: "user" as const, evidence: null, terms: "extra" as const }] }));
    const verdict = (t: string) => { const l = later(b, t); return compare(l.b, l.p)!.verdict; };
    expect(verdict("Please do the product photography too.")).toBe("excluded");
    expect(verdict("We want the weekly newsletter.")).toBe("extra");
    expect(verdict("Please add a page about our baking classes schedule.")).toBe("similar");
    expect(verdict("Add a map with directions.")).toBe("outside");
  });
});

describe("work the client did not ask for", () => {
  it("goes where the user puts it, in the brief and in the offer", async () => {
    const b = await sampleProject(), s = b.deliverables.filter((d) => d.basis === "suggested");
    expect(briefParts(b).undecided).toHaveLength(s.length);
    const c = { ...b, deliverables: b.deliverables.map((d) => (d.id === s[0].id ? { ...d, terms: "out" as const } : d.id === s[1].id ? { ...d, terms: "in" as const } : d)) };
    expect(briefParts(c).out.map((d) => d.id)).toEqual([s[0].id]);
    expect(briefParts(c).handover.map((d) => d.id)).toContain(s[1].id);
    expect(offerConditions(c)).toContain(`Not included in this price:\n- ${s[0].text}`);
  });
});

describe("the user's own changes", () => {
  it("are written down with before and after, and typing counts once", async () => {
    const a = await sampleProject(), id = a.requirements[0].id, was = a.requirements[0].text;
    const type = (b: Brief, text: string) => logOwn(b, { ...b, requirements: b.requirements.map((r) => (r.id === id ? { ...r, text } : r)) });
    const b = type(type(a, "New w"), "New words");
    expect(b.log).toMatchObject([{ what: "Reworded a requirement", before: was, after: "New words" }]);
    expect(type(b, was).log).toEqual([]);
  });
  it("do not include what the client said", async () => { const b = await sampleProject(true); expect(logOwn(b, applyProposal(b, b.replies[0].proposals[0]).brief).log).toEqual([]); });
});

describe("a backup file", () => {
  it("brings projects back whole, with a new id and without links", async () => {
    const b = await agreed();
    b.share = { id: "s", token: "secret-one", at: "", expires: "", sent: "", items: [] };
    b.versions[0].share = { id: "v", token: "secret-two", expires: "" };
    const file = backupText([b]);
    expect(file).not.toMatch(/secret-/);
    const r = readBackup(file, [])!;
    expect(r).toMatchObject({ known: 0, broken: 0 });
    expect(r.projects[0].id).not.toBe(b.id);
    expect({ ...r.projects[0], id: b.id }).toEqual({ ...b, share: null, versions: b.versions.map((v) => ({ ...v, share: null })) });
    expect(readBackup(file, [b])).toMatchObject({ projects: [], known: 1 });
  });
  it("refuses other files and skips a damaged project", async () => {
    for (const x of ["", "{}", "[]", "null", '{"app":"other","projects":[]}', "not json"]) expect(readBackup(x, [])).toBeNull();
    const file = JSON.parse(backupText([await sampleProject()]));
    file.projects.push({ title: "broken" });
    expect(readBackup(JSON.stringify(file), [])).toMatchObject({ broken: 1, projects: [{}] });
  });
});

it("a copy never shares an agreement link, and old projects still open", async () => {
  const b = saveVersion(await reviewed(), "");
  b.versions[0].share = { id: "v", token: "t", expires: "" };
  expect(copyOf(b).versions).toEqual([]);
  const old: Record<string, unknown> = { ...(await sampleProject()) };
  delete old.versions; delete old.requests; delete old.log;
  expect(BriefSchema.parse(old)).toMatchObject({ versions: [], requests: [], log: [] });
});
