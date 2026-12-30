import "server-only";
/** Projects and client links. Every query names the owner, so one visitor can never reach another's work. */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { BriefSchema, type Brief } from "../schema";
import type { Db } from "./db";

export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const secret = () => randomBytes(24).toString("base64url");
export const MAX_PROJECTS = 60;
const LINK_DAYS = 30;

export async function listProjects(db: Db, owner: string): Promise<Brief[]> {
  const rows = await db.query<{ doc: unknown }>("select doc from projects where owner = $1 order by updated_at desc limit $2", [owner, MAX_PROJECTS]);
  return rows.flatMap((r) => { const p = BriefSchema.safeParse(r.doc); return p.success ? [p.data] : []; });
}

/** Saves the newest copy. An older copy from a second tab never overwrites a newer one. */
export async function saveProject(db: Db, owner: string, b: Brief): Promise<"saved" | "stale" | "full" | "forbidden"> {
  const [mine] = await db.query<{ owner: string }>("select owner from projects where id = $1", [b.id]);
  if (mine && mine.owner !== owner) return "forbidden";
  if (!mine) {
    const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from projects where owner = $1", [owner]);
    if (n >= MAX_PROJECTS) return "full";
  }
  const rows = await db.query(
    `insert into projects (id, owner, title, doc, updated_at) values ($1, $2, $3, $4::jsonb, $5)
     on conflict (id) do update set title = excluded.title, doc = excluded.doc, updated_at = excluded.updated_at
     where projects.owner = excluded.owner and projects.updated_at <= excluded.updated_at returning id`,
    [b.id, owner, b.title.slice(0, 200), JSON.stringify(b), b.updatedAt],
  );
  return rows.length ? "saved" : "stale";
}
export const deleteProject = (db: Db, owner: string, id: string) => db.query("delete from projects where id = $1 and owner = $2", [id, owner]);

/* ---------- The client's link ---------- */

/** Exactly what the client's page shows. Nothing else about the project leaves the owner's account. */
export const PageSchema = z.object({
  title: z.string().trim().min(1).max(200), from: z.string().trim().max(80),
  questions: z.array(z.object({ id: z.string().max(80), text: z.string().trim().min(1).max(600), context: z.string().max(400), options: z.array(z.string().max(300)).max(5) })).max(12),
  assumptions: z.array(z.object({ id: z.string().max(80), text: z.string().trim().min(1).max(300) })).max(10),
  /** The user's own WhatsApp number, only when they chose to show it. */
  contact: z.string().regex(/^[1-9]\d{7,14}$/).optional(),
  /** Hindi for the lines above, by their English text. */
  hi: z.record(z.string().max(600), z.string().max(900)).refine((r) => Object.keys(r).length <= 80, "Too many lines.").optional(),
  /** Instead of questions: a version of the brief to say yes or no to. */
  agree: z.object({
    n: z.number().int().min(1).max(999), price: z.string().trim().max(80),
    groups: z.array(z.object({ title: z.string().max(80), lines: z.array(z.object({ label: z.string().max(700), text: z.string().max(1200) })).max(200) })).min(1).max(12),
    changes: z.array(z.string().max(2000)).max(100),
  }).optional(),
}).refine((p) => p.agree ? p.questions.length + p.assumptions.length === 0 : p.questions.length + p.assumptions.length > 0, "Choose at least one question first.");
export type ClientPage = z.infer<typeof PageSchema>;

export const AnswersSchema = z.object({
  answers: z.array(z.object({ id: z.string().max(80), text: z.string().trim().max(1000), unsure: z.boolean() })).max(22),
  extra: z.string().trim().max(3000),
  /** The language the client read the questions in, when it was not English. */
  lang: z.enum(["hi"]).optional(),
  agree: z.object({ ok: z.boolean(), name: z.string().trim().min(2, "Please write your name.").max(80) }).optional(),
}).refine((a) => !a.agree || a.agree.ok || a.extra, "Please write what should be different.").refine((a) => a.agree || a.extra || a.answers.some((x) => x.unsure || x.text), "Answer at least one question first.");
export type Answers = z.infer<typeof AnswersSchema>;
export interface ShareStatus { id: string; status: "waiting" | "answered" | "closed"; answers: Answers | null; answeredAt: string | null; expired: boolean }

export async function createShare(db: Db, owner: string, project: string, page: ClientPage): Promise<{ id: string; token: string; expires: string } | null> {
  const [mine] = await db.query("select 1 from projects where id = $1 and owner = $2", [project, owner]);
  if (!mine) return null;
  // One live link for each project, so a client never answers an old list.
  await db.query("update shares set status = 'closed' where project_id = $1 and status = 'waiting'", [project]);
  const id = randomUUID(), token = secret(), expires = new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString();
  // Only a hash is stored in this table. A leaked table cannot be used to open links.
  await db.query("insert into shares (id, token_hash, project_id, page, expires_at) values ($1, $2, $3, $4::jsonb, $5)", [id, hash(token), project, JSON.stringify(page), expires]);
  return { id, token, expires };
}
export async function shareStatus(db: Db, owner: string, project: string, share: string): Promise<ShareStatus | null> {
  const [s] = await db.query<{ id: string; status: ShareStatus["status"]; answers: Answers | null; answered_at: Date | string | null; expires_at: Date | string }>(
    "select s.* from shares s join projects p on p.id = s.project_id where s.id = $1 and s.project_id = $2 and p.owner = $3", [share, project, owner]);
  return s ? { id: s.id, status: s.status, answers: s.answers, answeredAt: s.answered_at ? new Date(s.answered_at).toISOString() : null, expired: new Date(s.expires_at) < new Date() } : null;
}
export const closeShare = (db: Db, owner: string, project: string, share: string) =>
  db.query("update shares set status = 'closed' where id = $1 and project_id = $2 and status = 'waiting' and exists (select 1 from projects p where p.id = $2 and p.owner = $3)", [share, project, owner]);

export type ClientView = { state: "open"; page: ClientPage } | { state: "answered"; page: ClientPage; answers: Answers } | { state: "gone" };
export async function openClientPage(db: Db, token: string): Promise<ClientView> {
  if (!/^[\w-]{20,64}$/.test(token)) return { state: "gone" };
  const [s] = await db.query<{ page: unknown; status: string; answers: Answers | null; expires_at: Date | string }>("select page, status, answers, expires_at from shares where token_hash = $1", [hash(token)]);
  const page = PageSchema.safeParse(s?.page);
  if (!s || !page.success || s.status === "closed" || (s.status === "waiting" && new Date(s.expires_at) < new Date())) return { state: "gone" };
  return s.status === "answered" && s.answers ? { state: "answered", page: page.data, answers: s.answers } : { state: "open", page: page.data };
}
/** One answer for each link. Returns false when it was already answered, closed or expired. */
export async function answerShare(db: Db, token: string, a: Answers): Promise<boolean> {
  const rows = await db.query("update shares set status = 'answered', answers = $2::jsonb, answered_at = now() where token_hash = $1 and status = 'waiting' and expires_at > now() returning id", [hash(token), JSON.stringify(a)]);
  return rows.length > 0;
}

/** Counts calls in the database, so the limit also holds when several servers run. */
export async function underLimit(db: Db, key: string, limit: number, minutes = 10): Promise<boolean> {
  const [r] = await db.query<{ hits: number }>(
    `insert into usage_limits (key, hits, resets_at) values ($1, 1, now() + make_interval(mins => $2))
     on conflict (key) do update set
       hits = case when usage_limits.resets_at < now() then 1 else usage_limits.hits + 1 end,
       resets_at = case when usage_limits.resets_at < now() then excluded.resets_at else usage_limits.resets_at end
     returning hits`, [key, minutes]);
  if (Math.random() < 0.02) await db.query("delete from usage_limits where resets_at < now() - interval '1 day'");
  return r.hits <= limit;
}
