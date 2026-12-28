"use client";
import { BUILDERS, optionOf } from "@/lib/blindspots";
import { DECISION } from "@/lib/decisions";
import type { BlindSpot, Brief } from "@/lib/schema";
import { BuilderFace } from "./builder-face";
import { Editable } from "./ui";
import { Section } from "./workspace";

const name = (id: string) => BUILDERS.find((x) => x.id === id)?.label ?? id;

export function BlindSpots({ b, change, action }: { b: Brief; change: (f: (b: Brief) => Brief) => void; action: React.ReactNode }) {
  const settled = (s: BlindSpot) => b.decisions.some((d) => d.id === s.decision && (d.status === "confirmed" || d.status === "not_needed"));
  const shared = b.blindSpots.filter((s) => s.kind === "shared" && !settled(s));
  const split = b.blindSpots.filter((s) => s.kind === "split" && !settled(s));
  const set = (s: BlindSpot, p: Partial<BlindSpot>) => change((x) => ({ ...x, blindSpots: x.blindSpots.map((y) => (y.decision === s.decision ? { ...y, ...p } : y)) }));
  const live = b.blindSpotSource === "live";
  const n = b.blindSpots[0]?.votes.length ?? BUILDERS.length;

  return (
    <Section id="blind-spots" title="Guesses you were about to make" action={action}
      intro="Five AI builders each planned this job alone. Where they all guessed the same, nobody would have thought to ask.">
      {b.blindSpotSource === "pending" && (
        <div role="status" className="flex flex-wrap items-center gap-4 rounded-lg bg-mint-soft px-4 py-4"><div className="thinking flex gap-1">{BUILDERS.map((x) => <BuilderFace key={x.id} id={x.id} size={38} />)}</div><p><b>Five builders are planning this job separately.</b><br />You can keep working. This takes about 15 seconds.</p></div>
      )}
      {(b.blindSpotSource === "failed" || b.blindSpotSource === "fixed") && (
        <div className="mb-4 rounded-lg bg-mari-soft px-4 py-3 text-[0.9375rem]"><p>{b.blindSpotSource === "failed" ? "The live check could not finish" : "Basic mode has no live builders"}, so this shows the guesses that were most common in our own test of AI-made plans.</p>
          {b.blindSpotSource === "failed" && <button type="button" className="mt-1 font-bold underline" onClick={() => change((x) => ({ ...x, blindSpotSource: "pending", blindSpots: [] }))}>Run the check again</button>}</div>
      )}
      {live && !shared.length && !split.length && <p>Nothing left to guess. Every decision here is settled.</p>}

      {shared.length > 0 && <>
        <h3 className="font-bold">{live ? `All ${n} assumed the same` : "Common hidden assumptions"}</h3>
        <p className="text-[0.9375rem] text-muted">A guess, not a fact. Tick it to say it out loud in your message. It stays “to be confirmed” until the client answers.</p>
        <ul className="mt-2 divide-y divide-line">{shared.map((s) => (
          <li key={s.decision} data-testid="shared" className="flex items-start gap-3 py-3">
            <input type="checkbox" checked={s.include} onChange={(e) => set(s, { include: e.target.checked })} aria-label={`Include in message: ${s.assumption}`} className="mt-0.5 size-6 shrink-0 cursor-pointer accent-leaf" />
            <div className="min-w-0 flex-1"><p className="text-sm text-muted">{DECISION[s.decision].label}</p><Editable className="font-semibold" label={`Assumption about ${DECISION[s.decision].label}`} value={s.assumption} onChange={(assumption) => set(s, { assumption })} /></div>
            {live && <div className="hidden shrink-0 -space-x-1 sm:flex" title={`All ${s.votes.length} builders chose: ${optionOf(s.decision, s.votes[0].option)?.label}`}>{s.votes.map((v) => <BuilderFace key={v.builder} id={v.builder} size={26} />)}</div>}
          </li>))}</ul>
      </>}

      {split.length > 0 && <div className="mt-6">
        <h3 className="font-bold">They disagreed</h3><p className="text-[0.9375rem] text-muted">A real choice with more than one sensible answer, so ask the client.</p>
        <ul className="mt-2 divide-y divide-line">{split.map((s) => {
          const groups = [...new Set(s.votes.map((v) => v.option))].map((o) => ({ o, who: s.votes.filter((v) => v.option === o) })).sort((x, y) => y.who.length - x.who.length);
          return (
            <li key={s.decision} data-testid="split" className="py-3"><p className="font-semibold">{DECISION[s.decision].label}</p>
              <ul className="mt-2 flex flex-wrap gap-x-8 gap-y-3">{groups.map(({ o, who }) => (
                <li key={o} className="flex items-center gap-2.5"><span className="flex -space-x-1" title={who.map((v) => name(v.builder)).join(", ")}>{who.map((v) => <BuilderFace key={v.builder} id={v.builder} size={30} />)}</span><span className="sr-only">{who.map((v) => name(v.builder)).join(", ")}: </span>{optionOf(s.decision, o)?.label}</li>))}</ul>
            </li>);
        })}</ul></div>}
    </Section>
  );
}
