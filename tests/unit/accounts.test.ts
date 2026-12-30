/** Real Postgres (PGlite) in memory, so the SQL itself is tested. */
import { beforeAll, describe, expect, it } from "vitest";
import { basicBrief } from "@/lib/basic";
import { changePassword, claim, deleteAccount, endSession, login, ownerKey, register, RegisterSchema, resetPassword, sessionAccount, startSession } from "@/lib/server/accounts";
import { getDb, type Db } from "@/lib/server/db";
import { createShare, listProjects, openClientPage, saveProject } from "@/lib/server/projects";

let db: Db;
beforeAll(async () => { process.env.LOCAL_DB_DIR = "memory://"; delete process.env.DATABASE_URL; delete process.env.VERCEL; db = (await getDb())!; }, 60_000);
const PASS = "paper cake river";
const person = async (email: string) => (await register(db, { name: "Asha", email, password: PASS }))!;
const work = async (owner: string, n = 1) => { for (let i = 0; i < n; i++) expect(await saveProject(db, owner, { ...basicBrief("We need a website."), title: `P${i}`, updatedAt: new Date(1.8e12 + i * 1000).toISOString() })).toBe("saved"); };

describe("accounts", () => {
  it("take one account for each address, and only the right password", async () => {
    const { account } = await person("one@example.com");
    expect(await register(db, { name: "Other", email: "one@example.com", password: PASS })).toBeNull();
    expect(await login(db, { email: "one@example.com", password: PASS })).toEqual(account);
    expect(await login(db, { email: "one@example.com", password: "wrong words here" })).toBeNull();
    expect(await login(db, { email: "nobody@example.com", password: PASS })).toBeNull();
  });
  it("clean the address and refuse weak passwords", () => {
    expect(RegisterSchema.parse({ name: " A ", email: " Asha@Example.COM ", password: PASS })).toMatchObject({ name: "A", email: "asha@example.com" });
    for (const password of ["short", "password123", "12345678", "aaaaaaaaaa", "Qwerty123!"]) expect(RegisterSchema.safeParse({ name: "A", email: "a@example.com", password }).success, password).toBe(false);
    expect(RegisterSchema.safeParse({ name: "A", email: "not an address", password: PASS }).success).toBe(false);
  });
  it("keep no password, code or session in readable form", async () => {
    const { account, recovery } = await person("two@example.com"), token = await startSession(db, account.id);
    const all = JSON.stringify([await db.query("select * from users"), await db.query("select * from sessions")]);
    for (const secret of [PASS, recovery, recovery.replaceAll("-", ""), token]) expect(all).not.toContain(secret);
  });
  it("end a session on request and when its time is over", async () => {
    const { account } = await person("three@example.com"), a = await startSession(db, account.id), b = await startSession(db, account.id);
    expect(await sessionAccount(db, a)).toEqual(account);
    await endSession(db, a);
    expect(await sessionAccount(db, a)).toBeNull();
    await db.query("update sessions set expires_at = now() - interval '1 minute' where user_id = $1", [account.id]);
    expect(await sessionAccount(db, b)).toBeNull();
  });
  it("sign out every device after a new password", async () => {
    const { account } = await person("four@example.com"), t = await startSession(db, account.id);
    expect(await changePassword(db, account.id, { current: "wrong words here", password: "another long one" })).toBe(false);
    expect(await sessionAccount(db, t)).toEqual(account);
    expect(await changePassword(db, account.id, { current: PASS, password: "another long one" })).toBe(true);
    expect(await sessionAccount(db, t)).toBeNull();
    expect(await login(db, { email: account.email, password: PASS })).toBeNull();
  });
  it("take a recovery code once, however it is typed", async () => {
    const { account, recovery } = await person("five@example.com"), t = await startSession(db, account.id);
    expect(await resetPassword(db, { email: account.email, code: "AAAAA-AAAAA-AAAAA-AAAAA", password: "another long one" })).toBeNull();
    expect(await resetPassword(db, { email: "one@example.com", code: recovery, password: "another long one" }), "the code belongs to one person").toBeNull();
    const done = (await resetPassword(db, { email: account.email, code: ` ${recovery.toLowerCase().replaceAll("-", " ")} `, password: "another long one" }))!;
    expect(done.recovery).not.toBe(recovery);
    expect(await sessionAccount(db, t)).toBeNull();
    expect(await login(db, { email: account.email, password: "another long one" })).toEqual(account);
    expect(await resetPassword(db, { email: account.email, code: recovery, password: "a third long one" })).toBeNull();
  });
  it("bring along the work of this browser, newest first, as far as there is room", async () => {
    const { account } = await person("six@example.com"), mine = ownerKey(account.id);
    await work(mine, 58); await work("guest-6", 4); await work("guest-7");
    expect(await claim(db, "guest-6", account.id)).toEqual({ moved: 2, left: 2 });
    expect((await listProjects(db, "guest-6")).map((b) => b.title)).toEqual(["P1", "P0"]);
    expect(await listProjects(db, mine)).toHaveLength(60);
    expect(await listProjects(db, "guest-7")).toHaveLength(1);
  });
  it("are deleted with their projects and client links, and nobody else’s", async () => {
    const { account } = await person("seven@example.com"), other = (await person("eight@example.com")).account;
    await work(ownerKey(account.id)); await work(ownerKey(other.id));
    const [b] = await listProjects(db, ownerKey(account.id));
    const link = (await createShare(db, ownerKey(account.id), b.id, { title: "T", from: "", questions: [{ id: "q", text: "Q?", context: "", options: [] }], assumptions: [] }))!;
    expect(await deleteAccount(db, account.id, "wrong words here")).toBe(false);
    expect(await deleteAccount(db, account.id, PASS)).toBe(true);
    expect(await listProjects(db, ownerKey(account.id))).toEqual([]);
    expect(await openClientPage(db, link.token)).toEqual({ state: "gone" });
    expect(await login(db, { email: account.email, password: PASS })).toBeNull();
    expect(await listProjects(db, ownerKey(other.id))).toHaveLength(1);
  });
});
