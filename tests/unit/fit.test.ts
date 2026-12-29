import { describe, expect, it } from "vitest";
import { assembleBrief } from "@/lib/assemble";
import type { DecisionId } from "@/lib/decisions";
import { briefParts } from "@/lib/output";
import { applyProposal, basicReading, checkReply, linkReading, replyPoints } from "@/lib/reply";
import { judgedOver } from "@/lib/situations";
import type { Brief, Reading } from "@/lib/schema";

const CLINIC = "I run three physiotherapy clinics in Pune. I want an app where patients book sessions, pay and see their exercise videos. We would like to launch in May. Budget is flexible but not crazy.";
const COSY = "Warm colours and big photos, like a cosy cafe";
const empty: Reading = { title: "T", requirements: [], ambiguities: [], decisions: [], contradictions: [], deliverables: [], suggestions: [] };
const build = (source: string, r: Partial<Reading>) => assembleBrief(source, { ...empty, ...r }, { engine: "ai", model: "test" });
const dec = (id: DecisionId, state: "stated" | "unclear" | "absent", quote = "") => ({ id, state, quote, question: "", reason: "" });
const clinic = (...ids: DecisionId[]) => build(CLINIC, { decisions: ids.map((id) => dec(id, "absent")) });

/** The client's own page: one typed answer to one question. */
const typed = (b: Brief, id: DecisionId, answer: string) => {
  const q = b.questions.find((x) => x.related.id === id)!;
  const points = replyPoints(b);
  const { text, reading } = linkReading(b, [{ id: q.id, kind: "question" }], [{ id: q.id, text: answer, unsure: false }], "", points);
  const r = checkReply(b, text, reading, points, "basic");
  return { card: r.proposals.find((p) => p.targets.some((t) => t.id === id))!, points };
};

describe("an answer has to be about the question", () => {
  it.each<[DecisionId, string]>([
    ["budget", COSY], ["payment", COSY], ["deadline", COSY], ["budget", "Priya will decide"], ["deadline", "UPI only"],
    ["hosting", COSY], ["approver", "Cash on delivery"], ["content", "₹60,000 at most"], ["revisions", COSY],
  ])("%s is not settled by “%s”", (id, answer) => {
    const b = clinic(id);
    const { card } = typed(b, id, answer);
    expect(card.firm).toBe(false);
    expect(card.note).toMatch(/does not|sounds like/i);
    const after = applyProposal(b, card).brief;
    expect(after.decisions.find((d) => d.id === id)).toMatchObject({ status: "unclear", answer: "" });
  });

  it.each<[DecisionId, string]>([
    ["budget", "₹60,000 at most"], ["budget", "60 hazaar"], ["budget", "Two lakh"], ["budget", "No fixed limit, send us your price"], ["budget", "As low as you can go"],
    ["deadline", "Before Diwali"], ["deadline", "20 March"], ["deadline", "No rush"], ["deadline", "End of next month"], ["deadline", "Before the wedding season"],
    ["payment", "UPI only"], ["payment", "At the counter"], ["payment", "They pay at the clinic"], ["payment", "Nobody pays, it is free"],
    ["approver", "Priya, my sister"], ["approver", "Me and my husband"], ["hosting", "My cousin handles that"], ["content", "My staff has the photos"],
    ["style", COSY], ["revisions", "Until I am happy"], ["done", "When patients can pay by UPI"], ["features", "Patients pay online and pick a date"], ["upkeep", "My daughter will"],
  ])("%s is settled by “%s”", (id, answer) => {
    expect(typed(clinic(id), id, answer).card).toMatchObject({ firm: true, note: "" });
  });

  it("does not question an answer the client tapped", () => {
    const b = clinic("payment");
    expect(typed(b, "payment", b.questions.find((q) => q.related.id === "payment")!.options[0]).card.firm).toBe(true);
  });

  it("checks a pasted reply in the same way", () => {
    const b = { ...clinic("budget"), sent: "1. What budget have you set aside, and is it a fixed limit?" };
    const points = replyPoints(b);
    const reply = `1. ${COSY}`;
    expect(checkReply(b, reply, basicReading(b, reply, points), points, "basic").proposals[0].firm).toBe(false);
  });

  it("does not explain a vague amount with words about something else", () => {
    const b = build(CLINIC, { ambiguities: [{ phrase: "Budget is flexible but not crazy", explanation: "No amount.", why: "", question: "What is the most you want to spend?", meanings: [] }] });
    const q = b.questions.find((x) => x.related.kind === "ambiguity")!;
    const points = replyPoints(b);
    const { text, reading } = linkReading(b, [{ id: q.id, kind: "question" }], [{ id: q.id, text: COSY, unsure: false }], "", points);
    expect(checkReply(b, text, reading, points, "basic").proposals[0].firm).toBe(false);
  });

  it("lets the judge refuse a typed answer to a situation, but never a tapped one", () => {
    const told = (id: string, tapped: boolean) => ({ id, settled: true, answer: "x", quote: "x", doubt: "", tapped });
    const no = (id: string) => ({ id, settled: false, answer: "", quote: "", doubt: "" });
    const out = judgedOver([told("s1", true), told("s2", false), told("s3", false)], [no("s1"), no("s2")]);
    expect(out.map((v) => [v.id, v.settled])).toEqual([["s1", true], ["s3", true], ["s2", false]]);
  });
});

describe("limits and facts are not features", () => {
  const req = (text: string, quote: string, category: "functional" | "non_functional" | "constraint" | "stakeholder" = "functional") => ({ text, quote, category });

  it("moves a wrong category to the right one", () => {
    const b = build(CLINIC, { requirements: [
      req("The client owns three physiotherapy clinics in Pune.", "I run three physiotherapy clinics in Pune"),
      req("Budget is flexible but not crazy.", "Budget is flexible but not crazy"),
      req("The product launches in May.", "We would like to launch in May"),
      req("Patients can book sessions.", "patients book sessions"),
    ] });
    expect(b.requirements.map((r) => r.category)).toEqual(["stakeholder", "constraint", "constraint", "functional"]);
  });

  it("keeps features that only mention money, dates or people", () => {
    const source = "Customers can filter by price. Show the opening date on the home page. We have a loyalty card that members can use. Staff can set a deadline for each task. The client list can be exported.";
    const b = build(source, { requirements: [
      req("Customers can filter by price.", "Customers can filter by price"), req("The home page shows the opening date.", "Show the opening date on the home page"),
      req("Members can use the loyalty card.", "loyalty card that members can use"), req("Staff can set a deadline for each task.", "Staff can set a deadline for each task"),
      req("The client list can be exported.", "The client list can be exported"),
    ] });
    expect(new Set(b.requirements.map((r) => r.category))).toEqual(new Set(["functional"]));
  });

  it("lists only what is built as included, and each limit once", () => {
    const b = build(CLINIC, {
      requirements: [
        req("The client owns three physiotherapy clinics in Pune.", "I run three physiotherapy clinics in Pune", "stakeholder"),
        req("Patients can book sessions.", "patients book sessions"), req("The budget is flexible.", "Budget is flexible but not crazy", "constraint"),
      ],
      decisions: [dec("budget", "stated", "Budget is flexible but not crazy")],
    });
    const parts = briefParts(b);
    expect(parts.included.map((r) => r.text)).toEqual(["Patients can book sessions."]);
    expect(parts.background.map((r) => r.text)).toEqual(["The client owns three physiotherapy clinics in Pune."]);
  });

  it("does not list a new date from a reply as something to build", () => {
    const b = clinic("deadline");
    const reply = "The opening has moved to 20 March. We also want a page for our classes.";
    const r = checkReply(b, reply, { answers: [], changes: [], additions: [
      { text: "Opening moved to 20 March.", quote: "The opening has moved to 20 March", category: "functional" },
      { text: "Add a page for classes.", quote: "We also want a page for our classes", category: "functional" },
    ] }, replyPoints(b), "ai");
    expect(r.proposals.map((p) => p.category)).toEqual(["constraint", "functional"]);
  });

  it("does not call “an app” decided while it asks which kind of app", () => {
    const b = build(CLINIC, {
      decisions: [dec("platform", "stated", "I want an app")],
      ambiguities: [{ phrase: "app", explanation: "Phone or web.", why: "", question: "Do you need an app from the app stores, or a website?", meanings: ["App store app", "Website"] }],
    });
    expect(b.decisions.find((d) => d.id === "platform")!.status).toBe("unclear");
    expect(b.questions.filter((q) => /app stores/.test(q.text))).toHaveLength(1);
  });
});
