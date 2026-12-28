"use client";
import { useMemo } from "react";
import type { Brief } from "@/lib/schema";
import { CopyButton } from "./ui";

export interface Focus { start: number; end: number }
type Tone = "confirmed" | "unclear" | "conflict";

/** Cuts the original text at every evidence edge. The pieces always join back to the exact original. */
export function segments(b: Pick<Brief, "source" | "requirements" | "ambiguities" | "decisions" | "contradictions">) {
  const spans: { start: number; end: number; tone: Tone; target: string }[] = [
    ...b.requirements.flatMap((r) => (r.evidence ? [{ ...r.evidence, tone: r.status as Tone, target: r.id }] : [])),
    ...b.decisions.flatMap((d) => (d.evidence && d.status === "confirmed" ? [{ ...d.evidence, tone: "confirmed" as Tone, target: `dec-${d.id}` }] : [])),
    ...b.ambiguities.flatMap((a) => (a.evidence ? [{ ...a.evidence, tone: "unclear" as Tone, target: a.id }] : [])),
    ...b.contradictions.flatMap((c) => [c.a, c.b].map((e) => ({ ...e, tone: "conflict" as Tone, target: c.id }))),
  ].filter((s) => s.end <= b.source.length);
  const edges = [...new Set([0, b.source.length, ...spans.flatMap((s) => [s.start, s.end])])].sort((x, y) => x - y);
  const rank: Record<Tone, number> = { confirmed: 0, unclear: 1, conflict: 2 };
  return edges.slice(0, -1).map((start, i) => {
    const end = edges[i + 1];
    const top = spans.filter((s) => s.start <= start && s.end >= end).sort((x, y) => rank[y.tone] - rank[x.tone] || x.end - x.start - (y.end - y.start))[0];
    return { start, text: b.source.slice(start, end), tone: top?.tone, target: top?.target };
  });
}

export function SourcePane({ brief, focus, onPick, onReuse }: { brief: Brief; focus: Focus | null; onPick: (target: string) => void; onReuse: () => void }) {
  const parts = useMemo(() => segments(brief), [brief]);
  const firstActive = focus ? parts.findIndex((p) => p.start >= focus.start && p.start < focus.end) : -1;
  return (
    <section id="source" aria-labelledby="source-title" className="flex min-h-0 flex-col rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-x-2 border-b border-line py-1.5 pr-2 pl-4">
        <h2 id="source-title" className="pt-0.5 font-bold">Original request</h2>
        <div className="flex"><button type="button" className="btn-quiet" onClick={onReuse}>Edit a copy</button><CopyButton what="original request" text={() => brief.source} /></div>
      </div>
      <div id="source-text" data-testid="source-text" className="min-h-0 overflow-y-auto px-4 py-4 leading-[1.75] break-words whitespace-pre-wrap" tabIndex={0} aria-label="The client's exact words">
        {parts.map((p, i) => {
          const active = !!focus && p.start >= focus.start && p.start < focus.end;
          if (!p.tone) return <span key={p.start} data-active={active || undefined} id={i === firstActive ? "active-quote" : undefined}>{p.text}</span>;
          return <mark key={p.start} id={i === firstActive ? "active-quote" : undefined} data-tone={p.tone} data-active={active} onClick={() => onPick(p.target!)} className="cursor-pointer">{p.text}</mark>;
        })}
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 pt-2.5 pb-2 text-sm text-muted">
        {([["confirmed", "Proves a point"], ["unclear", "Needs an answer"], ["conflict", "Contradicts"]] as const).map(([t, l]) => <span key={t} className="flex items-center gap-1.5"><mark data-tone={t} className="inline-block h-3.5 w-5" />{l}</span>)}
      </p>
    </section>
  );
}
