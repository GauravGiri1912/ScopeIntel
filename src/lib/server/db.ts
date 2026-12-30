import "server-only";
/**
 * One small query function over Postgres. With DATABASE_URL it uses that database. Without it, a computer
 * running the app gets a real Postgres inside the project folder (PGlite), so nothing has to be installed.
 * A deployed copy without DATABASE_URL has no database: projects stay in the browser and links are switched off.
 */
export interface Db { query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> }

const SCHEMA = [
  `create table if not exists projects (
    id text primary key, owner text not null, title text not null, doc jsonb not null,
    created_at timestamptz not null default now(), updated_at timestamptz not null)`,
  `create index if not exists projects_owner on projects (owner, updated_at desc)`,
  `create table if not exists shares (
    id text primary key, token_hash text not null unique,
    project_id text not null references projects (id) on delete cascade,
    page jsonb not null, status text not null default 'waiting' check (status in ('waiting', 'answered', 'closed')),
    answers jsonb, created_at timestamptz not null default now(), expires_at timestamptz not null, answered_at timestamptz)`,
  `create index if not exists shares_project on shares (project_id, created_at desc)`,
  `create table if not exists users (
    id text primary key, email text not null unique, name text not null, password text not null, recovery text not null,
    created_at timestamptz not null default now())`,
  // Google's number for the person. It is filled in once Google has confirmed the address.
  `alter table users add column if not exists google text`,
  `create unique index if not exists users_google on users (google)`,
  `create table if not exists sessions (
    token_hash text primary key, user_id text not null references users (id) on delete cascade, expires_at timestamptz not null)`,
  `create index if not exists sessions_user on sessions (user_id)`,
  `create table if not exists usage_limits (key text primary key, hits int not null, resets_at timestamptz not null)`,
];

async function open(): Promise<Db | null> {
  const url = process.env.DATABASE_URL?.trim();
  let db: Db;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 3, connectionTimeoutMillis: 8_000, idleTimeoutMillis: 10_000 });
    pool.on("error", (e) => console.error("[db] idle connection failed", e.message));
    db = { query: async <T,>(sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows as T[] };
  } else if (process.env.VERCEL) {
    return null;
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { mkdirSync } = await import("node:fs");
    const dir = process.env.LOCAL_DB_DIR?.trim() || ".data/db";
    if (!dir.startsWith("memory://")) mkdirSync(dir, { recursive: true });
    const lite = await PGlite.create(dir);
    db = { query: async <T,>(sql: string, params: unknown[] = []) => (await lite.query<T>(sql, params)).rows };
  }
  for (const s of SCHEMA) await db.query(s);
  return db;
}

// Kept on globalThis, because the page and API bundles each load this file.
const held = globalThis as unknown as { scopeintelDb?: Promise<Db | null> };
export function getDb(): Promise<Db | null> {
  held.scopeintelDb ??= open().catch((e) => { held.scopeintelDb = undefined; throw e; });
  return held.scopeintelDb;
}
