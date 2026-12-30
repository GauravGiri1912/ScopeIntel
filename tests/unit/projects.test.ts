/** Real Postgres (PGlite) in memory, so the SQL itself is tested. */
import { beforeAll, describe, expect, it } from "vitest";
import { basicBrief } from "@/lib/basic";
import { getDb, type Db } from "@/lib/server/db";
import { AnswersSchema, answerShare, closeShare, createShare, deleteProject, hash, listProjects, openClientPage, PageSchema, saveProject, shareStatus, underLimit } from "@/lib/server/projects";

let db: Db;
beforeAll(async () => { process.env.LOCAL_DB_DIR = "memory://"; delete process.env.DATABASE_URL; delete process.env.VERCEL; db = (await getDb())!; }, 60_000);
const page = { title: "Bakery", from: "Asha", questions: [{ id: "q1", text: "Refunds?", context: "", options: ["Yes", "No"] }], assumptions: [] };
const answers = { answers: [{ id: "q1", text: "No", unsure: false }], extra: "" };
const make = async (owner: string) => { const b = basicBrief("We need a website for our bakery."); expect(await saveProject(db, owner, b)).toBe("saved"); return b; };

describe("projects", () => {
  it("are saved, listed and deleted for their owner only", async () => {
    const b = await make("a1");
    expect((await listProjects(db, "a1")).map((x) => x.id)).toEqual([b.id]);
    expect(await listProjects(db, "someone else")).toEqual([]);
    expect(await saveProject(db, "someone else", { ...b, title: "Stolen", updatedAt: new Date(Date.now() + 9999).toISOString() })).toBe("forbidden");
    await deleteProject(db, "someone else", b.id);
    expect(await listProjects(db, "a1")).toHaveLength(1);
    await deleteProject(db, "a1", b.id);
    expect(await listProjects(db, "a1")).toEqual([]);
  });
  it("never lets an old copy replace a newer one", async () => {
    const b = await make("a2");
    expect(await saveProject(db, "a2", { ...b, title: "New", updatedAt: "2030-01-02T00:00:00.000Z" })).toBe("saved");
    expect(await saveProject(db, "a2", { ...b, title: "Old", updatedAt: "2030-01-01T00:00:00.000Z" })).toBe("stale");
    expect((await listProjects(db, "a2"))[0].title).toBe("New");
  });
});

describe("client links", () => {
  it("open once, take one answer, and show it to the owner only", async () => {
    const b = await make("b1");
    expect(await createShare(db, "someone else", b.id, page)).toBeNull();
    const s = (await createShare(db, "b1", b.id, page))!;
    expect(await openClientPage(db, s.token)).toMatchObject({ state: "open", page: { title: "Bakery" } });
    expect(await shareStatus(db, "b1", b.id, s.id)).toMatchObject({ status: "waiting", answers: null });
    expect(await answerShare(db, s.token, answers)).toBe(true);
    expect(await answerShare(db, s.token, answers)).toBe(false);
    expect(await shareStatus(db, "b1", b.id, s.id)).toMatchObject({ status: "answered", answers });
    expect(await shareStatus(db, "someone else", b.id, s.id)).toBeNull();
  });
  it("an agreement page needs a clear yes or no with a name, and a no needs a reason", () => {
    const base = { title: "Bakery", from: "", questions: [], assumptions: [] };
    const agree = { n: 1, price: "", groups: [{ title: "What is included", lines: [{ label: "", text: "Online orders" }] }], changes: [] };
    expect(PageSchema.safeParse(base).success).toBe(false);
    expect(PageSchema.safeParse({ ...base, agree }).success).toBe(true);
    expect(PageSchema.safeParse({ ...page, agree }).success, "questions and an agreement never share a page").toBe(false);
    const say = (a: object, extra = "") => AnswersSchema.safeParse({ answers: [], extra, agree: a }).success;
    expect(say({ ok: true, name: "Priya" })).toBe(true);
    expect(say({ ok: true, name: " " })).toBe(false);
    expect(say({ ok: false, name: "Priya" })).toBe(false);
    expect(say({ ok: false, name: "Priya" }, "No blog")).toBe(true);
  });
  it("store only a hash of the token", async () => {
    const b = await make("b2");
    const s = (await createShare(db, "b2", b.id, page))!;
    const [row] = await db.query<Record<string, unknown>>("select * from shares where id = $1", [s.id]);
    expect(JSON.stringify(row)).not.toContain(s.token);
    expect(row.token_hash).toBe(hash(s.token));
  });
  it("close when replaced, revoked, expired or deleted, and reject a wrong token", async () => {
    const b = await make("b3");
    const one = (await createShare(db, "b3", b.id, page))!, two = (await createShare(db, "b3", b.id, page))!;
    expect((await openClientPage(db, one.token)).state).toBe("gone");
    await closeShare(db, "someone else", b.id, two.id);
    expect((await openClientPage(db, two.token)).state).toBe("open");
    await closeShare(db, "b3", b.id, two.id);
    expect((await openClientPage(db, two.token)).state).toBe("gone");
    const three = (await createShare(db, "b3", b.id, page))!;
    await db.query("update shares set expires_at = now() - interval '1 minute' where id = $1", [three.id]);
    expect((await openClientPage(db, three.token)).state).toBe("gone");
    expect(await answerShare(db, three.token, answers)).toBe(false);
    const four = (await createShare(db, "b3", b.id, page))!;
    await deleteProject(db, "b3", b.id);
    expect((await openClientPage(db, four.token)).state).toBe("gone");
    expect((await openClientPage(db, "x".repeat(32))).state).toBe("gone");
    expect((await openClientPage(db, "' or 1=1 --")).state).toBe("gone");
  });
});

it("limits how often one address can call", async () => {
  const run = []; for (let i = 0; i < 4; i++) run.push(await underLimit(db, "k", 3));
  expect(run).toEqual([true, true, true, false]);
  await db.query("update usage_limits set resets_at = now() - interval '1 second' where key = 'k'");
  expect(await underLimit(db, "k", 3)).toBe(true);
});
