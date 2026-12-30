import "server-only";
/**
 * Accounts are optional. Without one, projects belong to a browser. With one, they belong to a person.
 * No email is ever sent, so a lost password is reset with a recovery code that is shown once.
 * Passwords are stored as scrypt hashes, sessions and recovery codes only as hashes of long random secrets.
 */
import { randomInt, randomUUID, scrypt, timingSafeEqual, randomBytes, type ScryptOptions } from "node:crypto";
import { z } from "zod";
import type { Db } from "./db";
import { hash, MAX_PROJECTS, secret } from "./projects";

export const SESSION_DAYS = 30;
export interface Account { id: string; name: string; email: string }

const COMMON = /^(?:password|passw0rd|qwerty|qwertyuiop|iloveyou|letmein|welcome|admin|abc|scopeintel|(?:0?1?2345678?9?0?))[\d!@#.]*$/i;
const Email = z.string().trim().toLowerCase().max(200).pipe(z.email("Check the email address."));
const Password = z.string().min(8, "Use at least 8 characters for the password.").max(200, "That password is too long.").refine((p) => !COMMON.test(p) && new Set(p).size > 3, "That password is easy to guess. Try three random words.");
export const RegisterSchema = z.object({ name: z.string().trim().min(1, "Write your name.").max(80), email: Email, password: Password });
export const LoginSchema = z.object({ email: Email, password: z.string().min(1, "Write your password.").max(200) });
export const ResetSchema = z.object({ email: Email, code: z.string().trim().min(1, "Write your recovery code.").max(60), password: Password });
export const ChangeSchema = z.object({ current: z.string().min(1, "Write your password.").max(200), password: Password });

const COST: ScryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(password.normalize("NFKC"), salt, 32, COST, (e, key) => (e ? no(e) : ok(key))));
async function seal(password: string) { const salt = randomBytes(16); return `${salt.toString("base64url")}.${(await derive(password, salt)).toString("base64url")}`; }
async function fits(password: string, sealed: string) {
  const [salt, key] = sealed.split(".").map((x) => Buffer.from(x, "base64url"));
  return timingSafeEqual(await derive(password, salt), key);
}
/** Checked when the address is unknown, so both answers take the same time. */
const NOBODY = `${Buffer.alloc(16).toString("base64url")}.${Buffer.alloc(32).toString("base64url")}`;

/** No letters or digits that look alike. 20 of 31 signs is about 99 bits. */
const SIGNS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => SIGNS[randomInt(SIGNS.length)]).join("")).join("-");
const codeHash = (code: string) => hash(code.toUpperCase().replace(/[^A-Z0-9]/g, ""));

export const ownerKey = (account: string) => `user:${account}`;

export async function register(db: Db, x: z.infer<typeof RegisterSchema>): Promise<{ account: Account; recovery: string } | null> {
  const id = randomUUID(), recovery = newCode();
  const rows = await db.query("insert into users (id, email, name, password, recovery) values ($1, $2, $3, $4, $5) on conflict (email) do nothing returning id", [id, x.email, x.name, await seal(x.password), codeHash(recovery)]);
  return rows.length ? { account: { id, name: x.name, email: x.email }, recovery } : null;
}
export async function login(db: Db, x: z.infer<typeof LoginSchema>): Promise<Account | null> {
  const [u] = await db.query<Account & { password: string }>("select id, name, email, password from users where email = $1", [x.email]);
  const ok = await fits(x.password, u?.password ?? NOBODY);
  return u && ok ? { id: u.id, name: u.name, email: u.email } : null;
}
/** The code works once. A new one is made, and every device is signed out. */
export async function resetPassword(db: Db, x: z.infer<typeof ResetSchema>): Promise<{ account: Account; recovery: string } | null> {
  const recovery = newCode(), sealed = await seal(x.password);
  const [u] = await db.query<Account>("update users set password = $3, recovery = $4 where email = $1 and recovery = $2 returning id, name, email", [x.email, codeHash(x.code), sealed, codeHash(recovery)]);
  if (!u) return null;
  await db.query("delete from sessions where user_id = $1", [u.id]);
  return { account: u, recovery };
}
const knows = async (db: Db, id: string, password: string) => {
  const [u] = await db.query<{ password: string }>("select password from users where id = $1", [id]);
  return !!u && fits(password, u.password);
};
/** Other devices are signed out. The caller then starts a new session for this one. */
export async function changePassword(db: Db, id: string, x: z.infer<typeof ChangeSchema>): Promise<boolean> {
  if (!(await knows(db, id, x.current))) return false;
  await db.query("update users set password = $2 where id = $1", [id, await seal(x.password)]);
  await db.query("delete from sessions where user_id = $1", [id]);
  return true;
}
/** Projects, client links, answers and sessions go with the account. */
export async function deleteAccount(db: Db, id: string, password: string): Promise<boolean> {
  if (!(await knows(db, id, password))) return false;
  await db.query("delete from projects where owner = $1", [ownerKey(id)]);
  await db.query("delete from users where id = $1", [id]);
  return true;
}

export async function startSession(db: Db, id: string): Promise<string> {
  const token = secret();
  await db.query("delete from sessions where expires_at < now()");
  await db.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)", [hash(token), id, new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString()]);
  return token;
}
export async function sessionAccount(db: Db, token: string): Promise<Account | null> {
  const [u] = await db.query<Account>("select u.id, u.name, u.email from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()", [hash(token)]);
  return u ?? null;
}
export const endSession = (db: Db, token: string) => db.query("delete from sessions where token_hash = $1", [hash(token)]);

/** Work made in this browser before signing in moves to the account, newest first, as far as there is room. */
export async function claim(db: Db, guest: string, id: string): Promise<{ moved: number; left: number }> {
  const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from projects where owner = $1", [ownerKey(id)]);
  const moved = await db.query("update projects set owner = $2 where id in (select id from projects where owner = $1 order by updated_at desc limit $3) returning id", [guest, ownerKey(id), Math.max(0, MAX_PROJECTS - n)]);
  const [{ left }] = await db.query<{ left: number }>("select count(*)::int as \"left\" from projects where owner = $1", [guest]);
  return { moved: moved.length, left };
}
