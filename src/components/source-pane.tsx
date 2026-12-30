"use client";
import { useMemo } from "react";
import type { Brief } from "@/lib/schema";
import { useProject } from "./project";
import { ChatNote } from "./chat-picker";
import { CopyButton } from "./ui";

type Tone = "confirmed" | "unclear" | "conflict";

/** Cuts the original text at every evidence edge. The pieces always join back to the exact original. */
export function segments(b: Pick<Brief, "source" | "requirements" | "ambiguities" | "decisions" | "contradictions" | "checks">, text = b.source, msg?: string) {
  const spans: { start: number; end: number; tone: Tone; target: string }[] = [
    ...b.requirements.flatMap((r) => (r.evidence ? [{ ...r.evidence, tone: r.status as Tone, target: r.id }] : [])),
    ...b.decisions.flatMap((d) => (d.evidence && d.status === "confirmed" ? [{ ...d.evidence, tone: "confirmed" as Tone, target: `dec-${d.id}` }] : [])),
    ...b.ambiguities.flatMap((a) => (a.evidence ? [{ ...a.evidence, tone: (a.answer.trim() ? "confirmed" : "unclear") as Tone, target: a.id }] : [])),
    ...b.contradictions.flatMap((c) => [c.a, c.b].map((e) => ({ ...e, tone: (c.resolution.trim() ? "confirmed" : "conflict") as Tone, target: c.id }))),
    ...b.contradictions.flatMap((c) => (c.resolvedBy ? [{ ...c.resolvedBy, tone: "confirmed" as Tone, target: c.id }] : [])),
    ...b.ambiguities.flatMap((a) => (a.answeredBy ? [{ ...a.answeredBy, tone: "confirmed" as Tone, target: a.id }] : [])),
    ...b.checks.flatMap((c) => (c.evidence ? [{ ...c.evidence, tone: "confirmed" as Tone, target: c.id }] : [])),
  ].filter((s) => s.msg === msg && s.end <= text.length);
  const edges = [...new Set([0, text.length, ...spans.flatMap((s) => [s.start, s.end])])].sort((x, y) => x - y);
  const rank: Record<Tone, number> = { confirmed: 0, unclear: 1, conflict: 2 };
  return edges.slice(0, -1).map((start, i) => {
    const end = edges[i + 1];
    const top = spans.filter((s) => s.start <= start && s.end >= end).sort((x, y) => rank[y.tone] - rank[x.tone] || x.end - x.start - (y.end - y.start))[0];
    return { start, text: text.slice(start, end), tone: top?.tone, target: top?.target };
  });
}

/** The client's messages with every proof marked. A click on a mark leads to the line that rests on it. */
export function SourcePane({ onPick }: { onPick: (target: string) => void }) {
  const { b, focus } = useProject();
  const messages = useMemo(() => [{ id: undefined as string | undefined, title: "First message", at: b.createdAt, parts: segments(b) }, ...b.replies.map((r, i) => ({ id: r.id as string | undefined, title: `Reply ${i + 1}`, at: r.at, parts: segments(b, r.text, r.id) }))], [b]);
  return (
    <section id="source" aria-labelledby="source-title" className="card flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-line py-2 pr-2 pl-5"><h2 id="source-title" className="text-lg font-bold">{b.replies.length ? "The client’s messages" : "The client’s message"}</h2><CopyButton what="the client’s first message" text={() => b.source} /></div>
      <div role="region" tabIndex={0} aria-label="The client’s exact words" className="min-h-0 overflow-y-auto px-5 py-4">
        {b.chat && <div className="mb-4 rounded-xl bg-canvas px-3.5 py-3"><ChatNote use={b.chat} /></div>}
        {messages.map((m) => {
          const on = focus && focus.msg === m.id ? focus : null;
          const active = (p: (typeof m.parts)[number]) => !!on && p.start >= on.start && p.start < on.end;
          const first = m.parts.findIndex(active);
          return (
            <div key={m.id ?? "first"} className="mb-5 last:mb-0">
              {b.replies.length > 0 && <h3 className="mb-1 font-sans text-sm font-semibold tracking-normal text-muted">{m.title}, {new Date(m.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</h3>}
              <div data-testid={m.id ? "reply-text" : "source-text"} className="leading-[1.8] break-words whitespace-pre-wrap">{m.parts.map((p, i) => p.tone
                ? <mark key={p.start} id={i === first ? "active-quote" : undefined} data-tone={p.tone} data-active={active(p)} onClick={() => onPick(p.target!)} className="cursor-pointer">{p.text}</mark>
                : <span key={p.start} id={i === first ? "active-quote" : undefined}>{p.text}</span>)}</div>
            </div>);
        })}
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-5 py-2.5 text-sm text-soft"><span><mark data-tone="confirmed" className="px-1">Marked</mark> proves a point</span><span><mark data-tone="unclear" className="px-1">Marked</mark> still a question</span>{b.contradictions.length > 0 && <span><mark data-tone="conflict" className="px-1">Marked</mark> contradiction</span>}</p>
    </section>
  );
}
