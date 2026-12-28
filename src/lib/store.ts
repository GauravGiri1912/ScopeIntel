"use client";
/** Drafts live in this browser only. One store, so every view shows the same saved data. */
import { useSyncExternalStore } from "react";
import { BriefSchema, type Brief } from "./schema";

const KEY = "briefready:drafts:v1";
const MAX_DRAFTS = 30;
let cache: Brief[] | null = null;
let saveFailed = false;
const listeners = new Set<() => void>();

function load(): Brief[] {
  if (cache) return cache;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    // A damaged or outdated draft is skipped, and never breaks the others.
    cache = Array.isArray(raw) ? raw.flatMap((x) => { const r = BriefSchema.safeParse(x); return r.success ? [r.data] : []; }) : [];
  } catch {
    cache = [];
  }
  return cache;
}
function commit(next: Brief[]) {
  cache = next.slice(0, MAX_DRAFTS);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cache = null; listener(); } };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

export const addDraft = (b: Brief) => commit([b, ...load()]);
export const removeDraft = (id: string) => commit(load().filter((b) => b.id !== id));
export const updateDraft = (id: string, change: (b: Brief) => Brief) =>
  commit(load().map((b) => (b.id === id ? { ...change(b), updatedAt: new Date().toISOString() } : b)));

/** null while the server-rendered page has not read this browser yet. */
export const useDrafts = () => useSyncExternalStore<Brief[] | null>(subscribe, load, () => null);
export const useSaveFailed = () => useSyncExternalStore(subscribe, () => saveFailed, () => false);
