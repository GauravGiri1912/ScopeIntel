"use client";
import { LoaderCircle, RotateCw } from "lucide-react";
import { useState } from "react";
import { newId } from "@/lib/assemble";
import { openAssumptions } from "@/lib/assumptions";
import { DECISION, isBlocking } from "@/lib/decisions";
import { sectionText } from "@/lib/output";
import { refuseCheck } from "@/lib/review";
import { checkQuestion, firstQuestions } from "@/lib/questions";
import { testAgain } from "@/lib/rounds";
import type { Brief, Check, DecisionState } from "@/lib/schema";
import { kindLabel } from "@/lib/situations";
import { ApiError } from "@/lib/client-api";
import { useProject } from "../project";
import { CopyButton, Editable, Notice, RemoveButton, Section, StatusMark, Switch } from "../ui";
import { Answer, Proof, ViewTitle } from "./parts";

export function ChecksView() {
  const { b, change } = useProject();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "stop" | "good"; text: string } | null>(null);
  const open = b.checks.filter((c) => c.status === "open"), settled = b.checks.filter((c) => c.status === "settled");
  const again = async () => {
    setBusy(true); setNote(null);
    try { change(await testAgain(b)); setNote({ tone: "good", text: "Tested again on everything the client has written so far." }); }
    catch (e) { setNote({ tone: "stop", text: e instanceof ApiError ? e.message : "The test could not run. Please try again." }); }
    setBusy(false);
  };
  return (
    <>
      <ViewTitle title="Try it before you build it" intro="Clear sentences can still hide an argument. These moments will happen after launch. Each one passes only when the client’s own words settle it.">
        <button type="button" className="btn-line" disabled={busy || !b.checks.length} onClick={again}>{busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <RotateCw size={18} aria-hidden="true" />}{busy ? "Testing" : "Test again"}</button></ViewTitle>
      <div className="space-y-6">
        {note && <Notice tone={note.tone} role={note.tone === "stop" ? "alert" : "status"}>{note.text}</Notice>}
        <section aria-labelledby="open-title"><h2 id="open-title" className="mb-3 text-xl font-bold">{open.length ? `${open.length} without an answer` : b.checks.length ? "Every situation has an answer" : "No situations yet"}</h2>
          <ul className="grid gap-4 lg:grid-cols-2">{open.map((c) => <OpenCard key={c.id} c={c} />)}</ul></section>
        {settled.length > 0 && <Section id="settled" title={`${settled.length} settled`} action={<CopyButton what="situations" text={() => sectionText(b, "checks")} />}><ul className="divide-y divide-line">{settled.map((c) => <SettledRow key={c.id} c={c} />)}</ul></Section>}
        <AddSituation />
        <Decisions />
      </div>
    </>
  );
}

const setCheck = (id: string, p: Partial<Check>) => (b: Brief): Brief => ({ ...b, checks: b.checks.map((c) => (c.id === id ? { ...c, ...p } : c)) });
const dropCheck = (id: string) => (b: Brief): Brief => ({ ...b, checks: b.checks.filter((c) => c.id !== id), questions: b.questions.filter((q) => q.related.id !== id) });

function OpenCard({ c }: { c: Check }) {
  const { b, change, act } = useProject();
  const q = b.questions.find((x) => x.related.id === c.id);
  const asked = !!q && firstQuestions(b).some((x) => x.id === q.id);
  return (
    <li id={c.id} data-testid="situation" data-status="open" className="card flex flex-col p-5">
      <div className="flex items-start justify-between gap-2"><span className="tag bg-ask-soft text-ask">{kindLabel(c.kind)}</span><RemoveButton what={`situation: ${c.scene}`} onClick={() => act("Removed a situation", dropCheck(c.id))} /></div>
      <h3 className="mt-1 text-xl leading-snug font-bold">{c.scene}</h3><p className="text-lg">{c.question}</p>
      {c.note && <p className="mt-2 text-[0.9375rem] text-soft">{c.note}</p>}
      {c.risk && <p className="mt-2 text-[0.9375rem] text-soft"><b className="text-ink">If nobody asks:</b> {c.risk}</p>}
      <div className="mt-auto space-y-2 pt-4"><Answer label={`Answer for: ${c.scene}`} placeholder="Already know the answer? Write it" value={c.answer} onChange={(answer) => answer && act("Answer saved", setCheck(c.id, { answer, status: "settled", by: "user", evidence: null, note: "", seen: undefined, before: undefined }))} />
        {q && <Switch on={asked} label={`Ask the client: ${c.scene}`} onChange={(on) => change((x) => ({ ...x, questions: x.questions.map((y) => (y.id === q.id ? { ...y, ask: on ? "always" : "never" } : y)) }))}>Ask the client</Switch>}</div>
    </li>
  );
}

function SettledRow({ c }: { c: Check }) {
  const { act } = useProject();
  return (
    <li id={c.id} data-testid="situation" data-status="settled" className="flex gap-3 py-4"><StatusMark kind="confirmed" />
      <div className="min-w-0 flex-1"><p><b>{c.scene}</b> <span className="text-soft">{c.question}</span></p><p className="mt-1 font-semibold">{c.answer}{c.seen === false && <a href="#client/round" className="tag ml-2 bg-marker underline">Review it</a>}</p>
        {c.evidence ? <Proof e={c.evidence} /> : <p className="text-sm text-muted">Answered by you, not by the client</p>}</div>
      {c.kind !== "said" && <button type="button" className="btn-quiet shrink-0 self-start" aria-label={`Open again: ${c.scene}`} onClick={() => act("Opened again", (x) => refuseCheck(x, c.id, "You opened this again. Not taken as the answer: "))}>Open again</button>}</li>
  );
}

function AddSituation() {
  const { change } = useProject();
  const [scene, setScene] = useState(""), [question, setQuestion] = useState("");
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scene.trim() || !question.trim()) return;
    const c: Check = { id: newId("chk"), kind: "own", scene: scene.trim(), question: question.trim(), options: [], risk: "", status: "open", answer: "", evidence: null, note: "", by: "client" };
    change((b) => ({ ...b, checks: [...b.checks, c], questions: [...b.questions, { ...checkQuestion(c, 0), ask: "always" }] }));
    setScene(""); setQuestion("");
  };
  return (
    <details className="card px-5 py-3"><summary className="min-h-11 content-center text-lg font-bold">Add a situation you have seen go wrong</summary>
      <form onSubmit={add} className="grid gap-3 pt-2 pb-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <label className="font-semibold">What happens<input required maxLength={300} value={scene} onChange={(e) => setScene(e.target.value)} placeholder="Two customers book the same table." className="field mt-1 block font-normal" /></label>
        <label className="font-semibold">What must be decided<input required maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Who gets it?" className="field mt-1 block font-normal" /></label>
        <button type="submit" className="btn-main min-h-12">Add it</button></form></details>
  );
}

function Decisions() {
  const { b, change } = useProject();
  const used = b.decisions.filter((d) => d.status !== "not_needed").sort((x, y) => Number(x.status === "confirmed") - Number(y.status === "confirmed") || DECISION[y.id].weight - DECISION[x.id].weight);
  const assumed = new Set(openAssumptions(b).map((a) => a.decision));
  const first = used.filter((d) => d.status !== "confirmed" && isBlocking(d.id) && !assumed.has(d.id)), done = used.filter((d) => d.status === "confirmed");
  const later = used.filter((d) => !first.includes(d) && !done.includes(d));
  const spare = b.decisions.filter((d) => d.status === "not_needed");
  const bringBack = (d: DecisionState) => change((x) => ({ ...x, decisions: x.decisions.map((y) => (y.id === d.id ? { ...y, status: "missing" } : y)), questions: x.questions.some((q) => q.related.id === d.id) ? x.questions : [...x.questions, { id: `q-decision-${d.id}`, text: DECISION[d.id].question, why: DECISION[d.id].why, weight: DECISION[d.id].weight, priority: "medium", related: { kind: "decision", id: d.id, label: DECISION[d.id].label }, origin: "client", answer: "", options: DECISION[d.id].choices ?? [], ask: "auto" }] }));
  return (
    <Section id="decisions" title="The basics every project needs" intro="A fixed list of 17 decisions, so what counts as missing never depends on the AI." action={<CopyButton what="key decisions" text={() => sectionText(b, "decisions")} />}>
      {first.length > 0 ? <><h3 className="border-b border-line pb-2 font-bold">These decide the price or the date</h3><ul className="divide-y divide-line">{first.map((d) => <DecisionRow key={d.id} d={d} />)}</ul></> : <p className="rounded-xl bg-good-soft px-4 py-3">No basic decision blocks a price.</p>}
      <Later title={`${later.length} smaller or covered by a usual guess`} list={later} /><Later title={`${done.length} settled`} list={done} />
      {spare.length > 0 && <details className="mt-3 border-t border-line pt-2"><summary className="min-h-11 content-center font-semibold text-soft">{spare.length} probably not needed here</summary><ul className="mt-1 flex flex-wrap gap-2">{spare.map((d) => <li key={d.id}><button type="button" title={d.note || undefined} className="min-h-11 rounded-ctl border border-line-2/60 px-3 hover:border-ink" onClick={() => bringBack(d)}>{DECISION[d.id].label}: add back</button></li>)}</ul></details>}
    </Section>
  );
}

const Later = ({ title, list }: { title: string; list: DecisionState[] }) => (list.length === 0 ? null : <details className="mt-3 border-t border-line pt-2"><summary className="min-h-11 content-center font-semibold">{title}</summary><ul className="divide-y divide-line">{list.map((d) => <DecisionRow key={d.id} d={d} />)}</ul></details>);

function DecisionRow({ d }: { d: DecisionState }) {
  const { b, change, act } = useProject();
  const info = DECISION[d.id];
  const assume = d.status === "confirmed" ? undefined : b.assumptions.find((a) => a.decision === d.id);
  const setAnswer = (answer: string) => act("Answer saved", (x) => ({ ...x, decisions: x.decisions.map((y) => (y.id === d.id ? { ...y, answer, origin: "user", status: answer ? "confirmed" : y.evidence ? "unclear" : "missing" } : y)) }));
  return (
    <li id={`dec-${d.id}`} data-testid="decision" className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-2">
      <div className="flex min-w-0 gap-3"><StatusMark kind={d.status === "confirmed" ? "confirmed" : assume?.include ? "assumed" : d.status === "unclear" ? "unclear" : "missing"} /><div className="min-w-0"><p className="font-semibold">{info.label}</p>
        {d.evidence && <Proof e={d.evidence} />}{d.status === "missing" && <p className="text-[0.9375rem] text-soft">Not mentioned. {info.why}</p>}
        {d.status === "confirmed" && d.origin === "client" && d.note && <p className="text-[0.9375rem]">{d.answer} <span className="text-soft">{d.note}</span></p>}{d.status === "unclear" && d.note && <p className="text-[0.9375rem] text-soft">{d.note}</p>}</div></div>
      {(d.status !== "confirmed" || d.origin !== "client") && <div className="min-w-0"><div className="flex items-center gap-1"><Answer label={`Answer for ${info.label}`} placeholder="Write the answer, if you have it" value={d.answer} onChange={setAnswer} />{!d.answer && <button type="button" aria-label={`${info.label} is not needed`} className="btn-quiet whitespace-nowrap" onClick={() => act(`${info.label} is not needed`, (x) => ({ ...x, decisions: x.decisions.map((y) => (y.id === d.id ? { ...y, status: "not_needed" } : y)) }))}>Not needed</button>}</div>
        {assume && <div className="mt-2 rounded-xl bg-canvas px-3.5 py-2.5"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-soft">Our usual guess, said out loud</p><Switch on={assume.include} label={`Tell the client our guess about ${info.label}`} onChange={(include) => change((x) => ({ ...x, assumptions: x.assumptions.map((a) => (a.decision === d.id ? { ...a, include } : a)) }))} /></div>
          <Editable label={`Guess about ${info.label}`} value={assume.text} onChange={(text) => change((x) => ({ ...x, assumptions: x.assumptions.map((a) => (a.decision === d.id ? { ...a, text } : a)) }))} /></div>}</div>}
    </li>
  );
}
