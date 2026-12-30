/** Projects belong to one browser. A backup file is how they survive a new computer or cleared cookies. */
import { BriefSchema, type Brief } from "./schema";

const APP = "scopeintel-backup";
/** Links are left out, because the file may be sent around and a link can be answered by anyone who has it. */
const withoutLinks = (b: Brief): Brief => ({ ...b, share: null, versions: b.versions.map((v) => ({ ...v, share: null })) });
export const backupText = (list: Brief[], at = new Date().toISOString()) => JSON.stringify({ app: APP, format: 1, at, projects: list.map(withoutLinks) });

/** The same project twice: same first message, made at the same moment. */
const same = (a: Brief, b: Brief) => a.createdAt === b.createdAt && a.source === b.source && a.title === b.title;

export interface Restored { projects: Brief[]; known: number; broken: number }
/** Every project is checked like any other input. It gets a new id, because the old one may belong to a browser that is gone. */
export function readBackup(text: string, here: Brief[]): Restored | null {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return null; }
  if (typeof raw !== "object" || raw === null || (raw as { app?: unknown }).app !== APP || !Array.isArray((raw as { projects?: unknown }).projects)) return null;
  const out: Restored = { projects: [], known: 0, broken: 0 };
  for (const x of (raw as { projects: unknown[] }).projects) {
    const p = BriefSchema.safeParse(x);
    if (!p.success) { out.broken++; continue; }
    if ([...here, ...out.projects].some((b) => same(b, p.data))) { out.known++; continue; }
    out.projects.push({ ...withoutLinks(p.data), id: crypto.randomUUID() });
  }
  return out;
}
