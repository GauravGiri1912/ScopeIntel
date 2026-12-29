"use client";
/** What every view of an open project shares. */
import { createContext, use, useSyncExternalStore } from "react";
import type { Brief, Evidence } from "@/lib/schema";

export const VIEWS = ["overview", "scope", "checks", "client", "brief"] as const;
export type View = (typeof VIEWS)[number];
export type Change = (f: (b: Brief) => Brief) => void;
export interface Project {
  b: Brief;
  /** An ordinary edit. */
  change: Change;
  /** A step worth taking back: it offers Undo and names what happened. */
  act: (what: string, f: (b: Brief) => Brief) => void;
  /** Shows a quote in the client's message. */
  show: (e: Evidence) => void;
  focus: Evidence | null;
  link: { answered: boolean; expired: boolean; busy: boolean; error: string; bring: () => void };
}
export const ProjectContext = createContext<Project | null>(null);
export const useProject = () => use(ProjectContext)!;

/* The open view lives in the address, so the back button and links work. "#scope/req-1" also points at one line. */
const parse = (hash: string): { view: View; target: string } => {
  const [view, ...rest] = hash.replace(/^#/, "").split("/");
  return { view: (VIEWS as readonly string[]).includes(view) ? (view as View) : "overview", target: rest.join("/") };
};
const subscribe = (l: () => void) => { window.addEventListener("hashchange", l); return () => window.removeEventListener("hashchange", l); };
export const useHash = () => parse(useSyncExternalStore(subscribe, () => location.hash, () => ""));
export const go = (view: View, target = "") => { location.hash = target ? `${view}/${target}` : view; };
/** Opens the closed parts around a line, so a link never leads to something hidden. */
export function reveal(id: string): HTMLElement | null {
  const el = document.getElementById(id);
  for (let d: Element | null | undefined = el?.closest("details"); d; d = d.parentElement?.closest("details")) (d as HTMLDetailsElement).open = true;
  return el;
}
export const replyLabel = (b: Brief, id: string) => { const i = b.replies.findIndex((r) => r.id === id); return i < 0 ? "First message" : `Reply ${i + 1}`; };
