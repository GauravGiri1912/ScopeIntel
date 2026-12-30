"use client";
import { Check, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { newId } from "@/lib/assemble";
import { CATEGORY_LABEL, PRIORITY_LABEL, sectionText } from "@/lib/output";
import type { Brief, Deliverable, Requirement } from "@/lib/schema";
import { go, reveal, useHash, useProject } from "../project";
import { SourcePane } from "../source-pane";
import { AddButton, CopyButton, Editable, RemoveButton, Section, Select, StatusMark, type Mark } from "../ui";
import { Answer, OriginTag, Proof, ViewTitle } from "./parts";

export function ScopeView() {
  const { b, change, act, show } = useProject();
  const { target } = useHash();
  // Categories and bins are needed rarely, so they stay out of the way of reading.
  const [editing, setEditing] = useState(false);
  const pick = (id: string) => {
    if (b.checks.some((c) => c.id === id) || id.startsWith("dec-")) return go("checks", id);
    if (target === id) { const el = reveal(id); el?.scrollIntoView({ block: "center" }); el?.animate?.([{ backgroundColor: "#fff4bd" }, { backgroundColor: "transparent" }], 1500); } else go("scope", id);
  };
  const confirmed = b.requirements.filter((r) => r.status === "confirmed"), unclear = b.requirements.filter((r) => r.status === "unclear");
  const copy = (id: Parameters<typeof sectionText>[1], what: string) => <CopyButton what={what} text={() => sectionText(b, id)} />;
  return (
    <>
      <ViewTitle title="Scope" intro="Everything here comes from the client’s words. Click a yellow quote to see it in the message, or click a line to reword it." >
        <button type="button" className="btn-line" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? <Check size={18} aria-hidden="true" /> : <Pencil size={18} aria-hidden="true" />}{editing ? "Done" : "Remove or sort lines"}</button></ViewTitle>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_23rem] xl:items-start">
        <div className="max-h-[45vh] xl:sticky xl:top-6 xl:order-2 xl:max-h-[calc(100dvh-3rem)] [&>section]:max-h-[inherit]"><SourcePane onPick={pick} /></div>
        <div className="min-w-0 space-y-6">
          {b.contradictions.length > 0 && <Section id="contradictions" title="The message disagrees with itself" intro="Your client gets this as a question. If you already know the answer, write it here." action={copy("contradictions", "contradictions")}>
            <ul className="divide-y divide-line">{b.contradictions.map((c) => (
              <li key={c.id} id={c.id} className="flex gap-3 py-4"><StatusMark kind={c.resolution.trim() ? "confirmed" : "conflict"} />
                <div className="min-w-0 flex-1 space-y-2"><p className="font-semibold">{c.summary}</p><p><Proof e={c.a} /></p><p><Proof e={c.b} /></p>
                  {c.resolvedBy ? <p><b>The client chose:</b> <Proof e={c.resolvedBy} /></p> : null}
                  <Answer label={`Answer for: ${c.summary}`} placeholder="Which one is right?" value={c.resolution} onChange={(resolution) => change((x) => ({ ...x, contradictions: x.contradictions.map((y) => (y.id === c.id ? { ...y, resolution, resolvedBy: null } : y)) }))} /></div></li>))}</ul></Section>}

          <Section id="requirements" title="What the client asked for" intro="Confirmed means the client wrote it and our code found the exact words." action={copy("requirements", "requirements")}>
            {unclear.length > 0 && <Group mark="unclear" title="Unclear" n={unclear.length}>{unclear.map((r) => <RequirementRow key={r.id} r={r} editing={editing} />)}</Group>}
            <Group mark="confirmed" title="Confirmed" n={confirmed.length} empty="Nothing in this message is firm and clear enough to confirm.">{confirmed.map((r) => <RequirementRow key={r.id} r={r} editing={editing} />)}</Group>
            <AddButton onClick={() => change((x) => ({ ...x, requirements: [...x.requirements, { id: newId("req"), text: "", category: "functional", status: "confirmed", evidence: null, note: "", origin: "user" }] }))}>Add a requirement</AddButton>
          </Section>

          <Section id="ambiguities" title="Words with more than one meaning" action={b.ambiguities.length ? copy("ambiguities", "vague wording") : undefined}>
            {b.ambiguities.length === 0 && <p className="text-soft">No vague wording found.</p>}
            <ul className="divide-y divide-line">{b.ambiguities.map((a) => {
              const set = (p: Partial<typeof a>) => change((x) => ({ ...x, ambiguities: x.ambiguities.map((y) => (y.id === a.id ? { ...y, ...p, origin: y.origin === "client" ? "edited" : y.origin } : y)) }));
              return (
                <li key={a.id} id={a.id} className="flex gap-3 py-4"><StatusMark kind={a.answer.trim() ? "confirmed" : "unclear"} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">{a.evidence ? <button type="button" onClick={() => show(a.evidence!)} className="text-left hover:underline"><span className="said font-semibold">{a.phrase}</span></button> : <Editable className="flex-1 font-semibold" label="Vague phrase" value={a.phrase} placeholder="The vague word or phrase" onChange={(phrase) => set({ phrase })} />}<OriginTag o={a.origin} /></div>
                    <Editable label={`What is uncertain about ${a.phrase}`} value={a.explanation} placeholder="What is uncertain?" onChange={(explanation) => set({ explanation })} />
                    {a.meanings.length > 0 && !a.answer.trim() && <ul className="flex flex-wrap gap-1.5 text-[0.9375rem]">{a.meanings.map((m) => <li key={m} className="rounded-md bg-ask-soft px-2 py-0.5">{m}</li>)}</ul>}
                    {a.answeredBy && <p><b>The client means:</b> <Proof e={a.answeredBy} /></p>}
                    <div className="pt-1"><Answer label={`Answer for ${a.phrase || "vague phrase"}`} placeholder="What does the client mean?" value={a.answer} onChange={(answer) => change((x) => ({ ...x, ambiguities: x.ambiguities.map((y) => (y.id === a.id ? { ...y, answer, answeredBy: null } : y)) }))} /></div></div>
                  <RemoveButton what={`“${a.phrase}”`} onClick={() => act(`Removed “${a.phrase}”`, (x) => ({ ...x, ambiguities: x.ambiguities.filter((y) => y.id !== a.id), questions: x.questions.filter((y) => y.related.id !== a.id) }))} /></li>);
            })}</ul>
            <AddButton onClick={() => change((x) => ({ ...x, ambiguities: [...x.ambiguities, { id: newId("amb"), phrase: "", explanation: "", why: "", meanings: [], evidence: null, origin: "user", answer: "", answeredBy: null }] }))}>Add a vague phrase</AddButton>
          </Section>

          <Deliverables editing={editing} />
          <GateLog b={b} />
        </div>
      </div>
    </>
  );
}

const Group = ({ mark, title, n, empty, children }: { mark: Mark; title: string; n: number; empty?: string; children: React.ReactNode }) => (
  <div className="mb-5"><h3 className="flex items-center gap-2 border-b border-line pb-2 text-lg font-bold"><StatusMark kind={mark} />{title}<span className="font-sans text-base font-normal text-muted tabular-nums">{n}</span></h3>{n === 0 && empty ? <p className="py-3 text-soft">{empty}</p> : <ul className="divide-y divide-line">{children}</ul>}</div>
);

function RequirementRow({ r, editing }: { r: Requirement; editing: boolean }) {
  const { change, act } = useProject();
  const set = (p: Partial<Requirement>) => change((x) => ({ ...x, requirements: x.requirements.map((y) => (y.id === r.id ? { ...y, ...p } : y)) }));
  const mine = r.origin === "user" ? ("user" as const) : ("edited" as const);
  return (
    <li id={r.id} data-testid="requirement" className="flex flex-wrap items-start gap-x-2 gap-y-1 py-3.5 sm:flex-nowrap">
      <div className="min-w-0 basis-full space-y-1 sm:flex-1 sm:basis-auto"><Editable className="font-semibold" label="Requirement" value={r.text} placeholder="Describe the requirement" onChange={(text) => set({ text, origin: mine })} />
        {r.evidence && <Proof e={r.evidence} />}{r.note && <p className="text-[0.9375rem] text-soft">{r.note}</p>}
        <div className="flex flex-wrap items-center gap-2">{r.status === "unclear" && <button type="button" className="btn-quiet -ml-2" onClick={() => act("Marked as settled", (x) => ({ ...x, requirements: x.requirements.map((y) => (y.id === r.id ? { ...y, status: "confirmed", origin: mine, note: "You marked this as settled." } : y)) }))}><Check size={16} aria-hidden="true" />I know this is settled</button>}<OriginTag o={r.origin} /></div></div>
      {(editing || !r.text.trim()) && <><Select label={`Category of ${r.text}`} value={r.category} options={CATEGORY_LABEL} onChange={(category) => set({ category })} />
      <RemoveButton what={r.text || "requirement"} onClick={() => act("Removed a requirement", (x) => ({ ...x, requirements: x.requirements.filter((y) => y.id !== r.id) }))} /></>}
    </li>
  );
}

const DELIVERABLE_LABEL: Record<Deliverable["category"], string> = { design: "Design", build: "Build", content: "Content", integration: "Connections", testing: "Testing", launch: "Launch" };
const BASIS = { requested: "Asked for by the client", user: "Added by you", suggested: "Suggested by AI, not requested" } as const;
function Deliverables({ editing }: { editing: boolean }) {
  const { b, change } = useProject();
  const add = (text: string, from?: string) => change((x) => ({ ...x, suggestions: x.suggestions.filter((y) => y.id !== from), deliverables: [...x.deliverables, { id: newId("del"), text, category: "build", priority: from ? "low" : "medium", basis: "user", evidence: null, done: false, flag: "" }] }));
  return (
    <Section id="deliverables" fold title="What you hand over" intro={`${b.deliverables.length} on the list${b.suggestions.length ? `, ${b.suggestions.length} ideas` : ""}`} action={<CopyButton what="deliverables" text={() => sectionText(b, "deliverables")} />}>
      {(["requested", "user", "suggested"] as const).map((basis) => {
        const items = b.deliverables.filter((d) => d.basis === basis);
        if (!items.length && basis !== "requested") return null;
        return <div key={basis} className="mb-4"><h3 className="border-b border-line pb-2 text-lg font-bold">{BASIS[basis]}</h3>{items.length === 0 && <p className="py-3 text-soft">The client did not name anything specific to hand over.</p>}<ul className="divide-y divide-line">{items.map((d) => <DeliverableRow key={d.id} d={d} editing={editing} />)}</ul></div>;
      })}
      <AddButton onClick={() => add("")}>Add a deliverable</AddButton>
      {b.suggestions.length > 0 && <div className="mt-4 rounded-xl bg-canvas px-4 py-3.5"><h3 className="text-lg font-bold">Ideas you could offer</h3><p className="text-sm text-soft">Made by AI. Not part of the brief unless you add them.</p>
        <ul className="mt-2 divide-y divide-line">{b.suggestions.map((s) => <li key={s.id} className="flex items-start justify-between gap-3 py-2.5"><span><b className="font-semibold">{s.text}</b> <span className="text-soft">{s.reason}</span></span><button type="button" className="btn-quiet shrink-0" aria-label={`Add ${s.text}`} onClick={() => add(s.text, s.id)}><Plus size={17} aria-hidden="true" />Add</button></li>)}</ul></div>}
    </Section>
  );
}
function DeliverableRow({ d, editing }: { d: Deliverable; editing: boolean }) {
  const { change, act } = useProject();
  const set = (p: Partial<Deliverable>) => change((x) => ({ ...x, deliverables: x.deliverables.map((y) => (y.id === d.id ? { ...y, ...p } : y)) }));
  return (
    <li id={d.id} data-testid="deliverable" className="flex flex-wrap items-start gap-x-3 gap-y-1.5 py-3.5">
      <input type="checkbox" checked={d.done} onChange={(e) => set({ done: e.target.checked })} aria-label={`Done: ${d.text}`} className="mt-0.5 size-6 shrink-0 cursor-pointer accent-good" />
      <div className="min-w-0 flex-1 basis-40"><div className={d.done ? "text-muted line-through" : ""}><Editable className="font-semibold" label="Deliverable" value={d.text} placeholder="What will you hand over?" onChange={(text) => set({ text })} /></div>
        {d.evidence && <Proof e={d.evidence} />}
        {d.flag && <p className="mt-1.5 rounded-lg bg-ask-soft px-3 py-2 text-[0.9375rem]">{d.flag} <button type="button" className="font-bold underline underline-offset-2" onClick={() => set({ flag: "" })}>Checked, keep it</button></p>}</div>
      {(editing || !d.text.trim()) && <div className="flex shrink-0 items-center gap-1.5 max-sm:pl-9"><Select label={`Type of ${d.text}`} value={d.category} options={DELIVERABLE_LABEL} onChange={(category) => set({ category })} /><Select label={`Priority of ${d.text}`} value={d.priority} options={PRIORITY_LABEL} onChange={(priority) => set({ priority })} />
        <RemoveButton what={d.text || "deliverable"} onClick={() => act("Removed a deliverable", (x) => ({ ...x, deliverables: x.deliverables.filter((y) => y.id !== d.id) }))} /></div>}
    </li>
  );
}

const CHECK_LABEL = { found: "Quote not found", added: "Something was added", vague: "Vague word", firm: "Not firm", conflict: "Contradiction", instruction: "Looks like an instruction" } as const;
/** Nothing disappears silently: what our code refused, and what no section uses. */
function GateLog({ b }: { b: Brief }) {
  if (!b.caught.length && !b.unused.length) return null;
  return (
    <Section id="log" fold title="What our code refused or left over" intro="Nothing the client wrote disappears silently.">
      {b.caught.length > 0 && <details><summary className="min-h-11 content-center font-semibold">{b.caught.length} of the AI’s claims were changed or rejected</summary><ul className="mb-3 space-y-2 rounded-xl bg-canvas px-4 py-3 text-[0.9375rem]">{b.caught.map((c, i) => <li key={i}><b className="font-semibold">{CHECK_LABEL[c.check]}:</b> {c.claim} <span className="text-soft">{c.result}</span></li>)}</ul></details>}
      {b.unused.length > 0 && <details><summary className="min-h-11 content-center font-semibold">{b.unused.length === 1 ? "1 sentence is" : `${b.unused.length} sentences are`} not used anywhere</summary><ul className="space-y-1.5 rounded-xl bg-canvas px-4 py-3">{b.unused.map((u) => <li key={u.start}><Proof e={u} /></li>)}</ul></details>}
    </Section>
  );
}
