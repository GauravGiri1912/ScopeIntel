"use client";
/**
 * One store for all projects. Every edit is kept in this browser at once, so typing never waits and
 * nothing is lost offline. A moment later the same copy is saved to the server, which is what makes
 * client links possible. The newer copy always wins.
 */
import { forget as forgetNumbers } from "./whatsapp";
import { useSyncExternalStore } from "react";
import { z } from "zod";
import { ApiError, call } from "./client-api";
import { BriefSchema, type Brief } from "./schema";

const KEY = "scopeintel:projects:v2";
const GONE = "scopeintel:deleted:v2";
const MAX_PROJECTS = 60;
export type SaveState = "loading" | "saving" | "saved" | "offline" | "browser" | "failed";

let cache: Brief[] | null = null;
let state: SaveState = "loading";
let synced = false;
const listeners = new Set<() => void>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const emit = () => listeners.forEach((l) => l());
const setState = (s: SaveState) => { if (s !== state) { state = s; emit(); } };

const read = <T,>(key: string, schema: z.ZodType<T>): T[] => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    // A damaged or outdated entry is skipped, and never breaks the others.
    return Array.isArray(raw) ? raw.flatMap((x) => { const r = schema.safeParse(x); return r.success ? [r.data] : []; }) : [];
  } catch {
    return [];
  }
};
const load = () => (cache ??= read(KEY, BriefSchema));
const byNewest = (a: Brief, b: Brief) => b.updatedAt.localeCompare(a.updatedAt);

function keep(next: Brief[]) {
  cache = next.slice(0, MAX_PROJECTS);
  let ok = true;
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { ok = false; }
  if (!ok) state = "failed";
  emit();
}

const Saved = z.object({ saved: z.boolean() });
/**
 * Saves go one after another. The first save of a new visitor sets the cookie that says who owns the
 * project. Two first saves at once would create two owners, and the project would be lost to both.
 */
let line: Promise<unknown> = Promise.resolve();
let waiting = 0;
/** True once the server has answered with this visitor's cookie. */
let known = false;
function push(id: string): Promise<boolean> {
  clearTimeout(timers.get(id));
  timers.delete(id);
  waiting++;
  const mine = line.then(() => send(id)).finally(() => { waiting--; });
  line = mine;
  return mine;
}
async function send(id: string, keepalive = false): Promise<boolean> {
  clearTimeout(timers.get(id));
  timers.delete(id);
  const b = load().find((x) => x.id === id);
  if (!b || state === "browser") return false;
  setState("saving");
  try {
    await call(`/api/projects/${id}`, "PUT", { brief: b }, Saved, undefined, keepalive);
    known = true;
    // Something may have been typed while this copy was on its way.
    if (!timers.size && waiting <= 1) setState("saved");
    return true;
  } catch (e) {
    const code = e instanceof ApiError ? e.code : "";
    setState(code === "no_database" ? "browser" : "offline");
    return code === "stale";
  }
}
const later = (id: string) => { clearTimeout(timers.get(id)); timers.set(id, setTimeout(() => void push(id), 700)); if (state !== "browser") setState("saving"); };

/** Saves now and says whether the server has it. A client link needs that. */
export const saveNow = (id: string) => push(id);

async function sync() {
  if (synced) return;
  synced = true;
  try {
    const { projects } = await call("/api/projects", "GET", undefined, z.object({ projects: z.array(BriefSchema) }));
    if (projects.length) known = true;
    const gone = read(GONE, z.string());
    const mine = new Map(load().map((b) => [b.id, b]));
    const theirs = new Map(projects.map((b) => [b.id, b]));
    for (const id of gone) if (theirs.has(id)) void forget(id);
    for (const [id, b] of theirs) if (!gone.includes(id) && (!mine.has(id) || mine.get(id)!.updatedAt < b.updatedAt)) mine.set(id, b);
    keep([...mine.values()].sort(byNewest));
    setState("saved");
    for (const b of mine.values()) if ((theirs.get(b.id)?.updatedAt ?? "") < b.updatedAt) later(b.id);
  } catch (e) {
    const none = e instanceof ApiError && e.code === "no_database";
    setState(none ? "browser" : "offline");
    // Offline is temporary, so the next change of page or connection tries again.
    if (!none) synced = false;
  }
}
async function forget(id: string) {
  try {
    await call(`/api/projects/${id}`, "DELETE", {}, z.object({ deleted: z.boolean() }));
    localStorage.setItem(GONE, JSON.stringify(read(GONE, z.string()).filter((x) => x !== id)));
  } catch { /* It stays on the list, and the next visit tries again. */ }
}

function subscribe(listener: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cache = null; listener(); } };
  // A page that closes cannot wait in line. Before the first save has finished it keeps the copy here, and the next visit sends it.
  const onHide = () => { if (known || !waiting) for (const id of [...timers.keys()]) void send(id, true); };
  const onOnline = () => { void sync(); if (state === "offline") load().forEach((b) => later(b.id)); };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  window.addEventListener("pagehide", onHide);
  window.addEventListener("online", onOnline);
  void sync();
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); window.removeEventListener("pagehide", onHide); window.removeEventListener("online", onOnline); };
}

export const addProject = (b: Brief) => { keep([b, ...load()]); later(b.id); };
/** A copy to try something else. The client's link stays with the original, because it can be answered only once. */
export const copyOf = (b: Brief, now = new Date().toISOString()): Brief => ({ ...structuredClone(b), id: crypto.randomUUID(), title: `${b.title.trim() || "Untitled project"} (copy)`, createdAt: now, updatedAt: now, share: null, versions: b.versions.filter((v) => v.state !== "draft") });
/** Every word must appear somewhere in the title or in what the client wrote. */
export const findProjects = (list: Brief[], words: string) => {
  const need = words.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((b) => { const text = [b.title, b.source, ...b.replies.map((r) => r.text)].join(" ").toLowerCase(); return need.every((w) => text.includes(w)); });
};
/** Adds restored projects. Returns how many there was room for. */
export function addProjects(list: Brief[]): number {
  const some = list.slice(0, Math.max(0, MAX_PROJECTS - load().length));
  keep([...some, ...load()].sort(byNewest));
  some.forEach((b) => later(b.id));
  return some.length;
}
export const updateProject = (id: string, change: (b: Brief) => Brief) => {
  keep(load().map((b) => (b.id === id ? { ...change(b), updatedAt: new Date().toISOString() } : b)));
  later(id);
};
export function removeProject(id: string) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  keep(load().filter((b) => b.id !== id));
  try { localStorage.setItem(GONE, JSON.stringify([...read(GONE, z.string()), id].slice(-200))); } catch { /* storage is full */ }
  forgetNumbers(id);
  if (state !== "browser") void forget(id);
}

/** null until this browser has been read. */
export const useProjects = () => useSyncExternalStore<Brief[] | null>(subscribe, load, () => null);
export const useSaveState = () => useSyncExternalStore<SaveState>(subscribe, () => state, () => "loading");
