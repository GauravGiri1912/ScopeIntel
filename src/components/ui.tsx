"use client";
import { ArrowRight, Check, ChevronDown, CircleDashed, Copy, HelpCircle, Plus, Trash2, TriangleAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/client-api";
import type { Evidence } from "@/lib/schema";

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2 rounded font-display text-[1.3rem] font-extrabold tracking-tight ${dark ? "text-white" : "text-ink"}`}>
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><rect width="26" height="26" rx="7" fill="#ffe04d" /><path d="M6.5 9h13M6.5 13.5h8" stroke="#2b1436" strokeWidth="2.6" strokeLinecap="round" /><path d="m12.5 18.2 2.4 2.3 4.8-5" stroke="#2b1436" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
      ScopeIntel
    </Link>
  );
}

/* ---------- One set of status signs everywhere: shape and colour, never colour alone ---------- */

export type Mark = "confirmed" | "unclear" | "missing" | "conflict" | "assumed";
const MARKS: Record<Mark, { label: string; box: string; icon: LucideIcon }> = {
  confirmed: { label: "Settled", box: "bg-mint text-ink", icon: Check },
  unclear: { label: "Still a question", box: "bg-peri text-ink", icon: HelpCircle },
  missing: { label: "Not mentioned", box: "bg-white text-ask ring-[1.5px] ring-ask ring-inset", icon: Plus },
  conflict: { label: "Contradiction", box: "bg-stop text-white", icon: TriangleAlert },
  assumed: { label: "Assumed, not confirmed", box: "bg-white text-soft ring-[1.5px] ring-line-2 ring-inset", icon: CircleDashed },
};
export function StatusMark({ kind, size = 24, label, pop }: { kind: Mark; size?: number; label?: string; pop?: boolean }) {
  const m = MARKS[kind];
  return <span role="img" aria-label={label ?? m.label} title={label ?? m.label} style={{ width: size, height: size }} className={`grid shrink-0 place-items-center rounded-full ${m.box} ${pop ? "pop" : ""}`}>{kind === "missing" ? <span className="size-1.5 rounded-full bg-ask" /> : <m.icon size={size * 0.62} strokeWidth={2.6} aria-hidden="true" />}</span>;
}

/** The client's exact words, in the highlighter. Leads to their place in the message. */
export const Said = ({ e, onShow, from }: { e: Evidence; onShow?: (e: Evidence) => void; from?: string }) => {
  const body = <span className="min-w-0 break-words"><span className="sr-only">Client’s words: </span><span className="said">{e.quote}</span>{from && <span className="ml-1.5 text-sm text-muted">{from}</span>}</span>;
  return onShow
    ? <button type="button" data-testid="quote" onClick={() => onShow(e)} title="Show in the client’s message" className="max-w-full text-left text-[0.9375rem] leading-relaxed hover:underline">{body}</button>
    : <span className="text-[0.9375rem] leading-relaxed">{body}</span>;
};

export function CopyButton({ text, label = "Copy", what, className = "btn-quiet", onCopied }: { text: () => string; label?: string; what: string; className?: string; onCopied?: (text: string) => void }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button type="button" className={className} aria-label={`${state === "done" ? "Copied" : state === "failed" ? "Copy failed" : label}: ${what}`} onClick={async () => {
      const copied = text();
      const ok = await copyText(copied);
      setState(ok ? "done" : "failed");
      if (ok) onCopied?.(copied);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), 2200);
    }}>
      {state === "done" ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
      <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Copy failed" : label}</span>
    </button>
  );
}

export function Editable({ value, onChange, label, className = "", placeholder }: { value: string; onChange: (v: string) => void; label: string; className?: string; placeholder?: string }) {
  return (
    <div className={`grow-wrap min-w-0 ${className}`} data-value={value || placeholder}>
      <textarea rows={1} value={value} aria-label={label} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function Select<T extends string>({ value, options, onChange, label }: { value: T; options: Record<T, string>; onChange: (v: T) => void; label: string }) {
  return (
    <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value as T)} className="h-9 max-w-full cursor-pointer rounded-lg border border-line bg-white px-2 text-sm font-semibold text-soft hover:border-ink hover:text-ink">
      {(Object.entries(options) as [T, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}

export function Switch({ on, onChange, label, children }: { on: boolean; onChange: (on: boolean) => void; label: string; children?: React.ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-1 text-sm font-semibold text-soft hover:text-ink">
      <span aria-hidden="true" className={`relative h-6 w-10 rounded-full transition-colors ${on ? "bg-good" : "bg-line-2"}`}><span className={`absolute top-1 left-1 size-4 rounded-full bg-white transition-transform ${on ? "translate-x-4" : ""}`} /></span>{children}
    </button>
  );
}

export const RemoveButton = ({ onClick, what }: { onClick: () => void; what: string }) => (
  <button type="button" onClick={onClick} aria-label={`Remove ${what}`} title="Remove" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-stop-soft hover:text-stop"><Trash2 size={17} aria-hidden="true" /></button>
);
export const AddButton = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="btn-quiet -ml-2 mt-2"><Plus size={18} aria-hidden="true" />{children}</button>
);
export const Next = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} className="inline-flex min-h-9 items-center gap-1.5 font-semibold underline decoration-line-2 underline-offset-4 hover:decoration-ink">{children}<ArrowRight size={16} aria-hidden="true" /></a>;

export function Section({ id, title, intro, action, fold, children }: { id: string; title: string; intro?: string; action?: React.ReactNode; /** Closed at first, for things that can wait. */ fold?: boolean; children: React.ReactNode }) {
  if (fold) return (
    <details id={id} className="card group px-4 sm:px-6"><summary className="flex min-h-15 list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden"><span><h2 className="text-xl font-bold">{title}</h2>{intro && <span className="mt-0.5 block text-[0.9375rem] text-soft">{intro}</span>}</span><ChevronDown size={22} aria-hidden="true" className="shrink-0 text-soft transition-transform group-open:rotate-180" /></summary>
      <div className="pb-5">{action && <div className="-mt-2 mb-1 flex justify-end">{action}</div>}{children}</div></details>
  );
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="card px-4 py-5 sm:px-6">
      <div className="mb-3 flex items-start justify-between gap-3"><div className="max-w-2xl"><h2 id={`${id}-title`} className="text-xl font-bold">{title}</h2>{intro && <p className="mt-1 text-[0.9375rem] text-soft">{intro}</p>}</div>{action && <div className="shrink-0">{action}</div>}</div>
      {children}
    </section>
  );
}
/** Asks before something that cannot be taken back. The safe button has the focus. */
export function Confirm({ title, text, yes, no = "Keep it", onYes, onClose }: { title: string; text: string; yes: string; no?: string; onYes: () => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={box} onClose={onClose} aria-labelledby="confirm-title" aria-describedby="confirm-text" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }} className="rise m-auto w-[min(28rem,calc(100vw-2rem))] rounded-card bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/60">
      <div className="p-6"><h2 id="confirm-title" className="text-2xl font-extrabold break-words">{title}</h2><p id="confirm-text" className="mt-2 text-soft">{text}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-2"><button type="button" autoFocus className="btn-line" onClick={() => box.current?.close()}>{no}</button><button type="button" className="btn bg-stop text-white hover:bg-[#8f0f3b]" onClick={() => { box.current?.close(); onYes(); }}>{yes}</button></div></div>
    </dialog>
  );
}
export const Notice = ({ tone = "stop", children, role }: { tone?: "stop" | "ask" | "good"; children: React.ReactNode; role?: "alert" | "status" }) => (
  <div role={role} className={`rounded-xl px-4 py-3.5 ${{ stop: "bg-stop-soft", ask: "bg-ask-soft", good: "bg-good-soft" }[tone]}`}>{children}</div>
);
