"use client";
import { useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/client-api";

export type Mark = "confirmed" | "unclear" | "missing" | "conflict";
export const MARK_LABEL: Record<Mark, string> = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing", conflict: "Contradiction" };

/** The same three symbols as in our plan: a tick, a question diamond and an empty dashed ring. */
export function StatusMark({ kind, size = 22, label }: { kind: Mark; size?: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#2b1436" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" role="img" aria-label={label ?? MARK_LABEL[kind]}>
      {kind === "confirmed" && <><circle cx="12" cy="12" r="10" fill="#a5dcc6" /><path d="m7.5 12.3 3 3 6-6.3" /></>}
      {kind === "unclear" && <><path d="M12 1.6 22.4 12 12 22.4 1.6 12z" fill="#ffb52e" /><path d="M9.9 9.6a2.2 2.2 0 1 1 3 2c-.6.3-.9.7-.9 1.4M12 16v.1" /></>}
      {kind === "missing" && <circle cx="12" cy="12" r="9.6" fill="#fff" stroke="#c01b51" strokeWidth="2.4" strokeDasharray="4 4.6" />}
      {kind === "conflict" && <><path d="M12 2.4 22.6 21H1.4z" fill="#ffe6ea" stroke="#c01b51" /><path d="M12 9.5v5M12 17.6v.1" stroke="#c01b51" /></>}
    </svg>
  );
}

const PATHS = {
  copy: "M9 9h11v11H9zM5 15H4V4h11v1", check: "m5 12.5 4.5 4.5L19 7.5", trash: "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13", plus: "M12 5v14M5 12h14",
  download: "M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 20h14", print: "M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z", quote: "M4 17h5l1-5V7H4v6h3zM14 17h5l1-5V7h-6v6h3z",
  undo: "M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3", arrow: "M5 12h14m-5.5-5.5L19 12l-5.5 5.5",
} as const;
export const Icon = ({ name, size = 18 }: { name: keyof typeof PATHS; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="-mt-0.5 shrink-0"><path d={PATHS[name]} /></svg>
);

export function CopyButton({ text, label = "Copy", what, className = "btn-quiet", onCopied }: { text: () => string; label?: string; what: string; className?: string; onCopied?: (text: string) => void }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button type="button" className={className} aria-label={`${label}: ${what}`} onClick={async () => {
      const copied = text();
      const ok = await copyText(copied);
      setState(ok ? "done" : "failed");
      if (ok) onCopied?.(copied);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), 2200);
    }}>
      <Icon name={state === "done" ? "check" : "copy"} />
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
    <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value as T)} className="h-8 max-w-full cursor-pointer rounded-md border border-line bg-white px-1.5 pt-0.5 text-sm font-semibold text-muted hover:border-ink hover:text-ink">
      {(Object.entries(options) as [T, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}

export const RemoveButton = ({ onClick, what }: { onClick: () => void; what: string }) => (
  <button type="button" onClick={onClick} aria-label={`Remove ${what}`} title="Remove" className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-blush hover:text-rasp"><Icon name="trash" /></button>
);
export const AddButton = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="btn-quiet -ml-2 mt-2"><Icon name="plus" />{children}</button>
);
