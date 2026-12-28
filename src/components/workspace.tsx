"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { newId, openDecisions } from "@/lib/assemble";
import { commonAssumptions, settledCount } from "@/lib/blindspots";
import { requestBlindSpots } from "@/lib/client-api";
import { DECISION } from "@/lib/decisions";
import { briefText, CATEGORY_LABEL, messageOf, PRIORITY_LABEL, readBack, sectionText, type SectionId } from "@/lib/output";
import { firstQuestions, isAnswered, isAssumed } from "@/lib/questions";
import { holdForReuse } from "@/lib/reuse";
import type { Brief, Deliverable, Evidence, Origin, Question, Requirement } from "@/lib/schema";
import { updateDraft, useDrafts, useSaveFailed } from "@/lib/store";
import { BlindSpots } from "./blind-spots";
import { ReplySection } from "./reply";
import { SourcePane, type Focus } from "./source-pane";
import { AddButton, CopyButton, Editable, Icon, RemoveButton, Select, StatusMark, type Mark } from "./ui";

type Change = (f: (b: Brief) => Brief) => void;
const running = new Set<string>();
const SHADE = ["confirmed", "unclear", "missing"];

export function Workspace({ id }: { id: string }) {
  const drafts = useDrafts();
  if (drafts === null) return <p className="p-10 text-center text-muted">Opening your brief</p>;
  const brief = drafts.find((d) => d.id === id);
  if (!brief) return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">This brief is not in this browser</h1>
      <p className="mt-2 text-ink-soft">Drafts are saved only on the device where they were made. They are never uploaded.</p>
      <Link href="/" className="btn-main mt-6">Start a new brief</Link>
    </div>
  );
  return <Editor brief={brief} />;
}

function Editor({ brief: b }: { brief: Brief }) {
  const router = useRouter();
  const [focus, setFocus] = useState<Focus | null>(null);
  const [undo, setUndo] = useState<{ what: string; before: Brief } | null>(null);
  const saveFailed = useSaveFailed();
  // Undo restores a snapshot, so any later edit must cancel it.
  const change: Change = useCallback((f) => { setUndo(null); updateDraft(b.id, f); }, [b.id]);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Any step worth taking back: it keeps a snapshot and names what happened. */
  const act = (what: string, f: (b: Brief) => Brief) => {
    setUndo({ what, before: b });
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), 8000);
    updateDraft(b.id, f);
  };
  const remove = (what: string, f: (b: Brief) => Brief) => act(`Removed ${what}`, f);
  const show = (e: Evidence) => {
    setFocus({ start: e.start, end: e.end, msg: e.msg });
    requestAnimationFrame(() => document.getElementById("active-quote")?.scrollIntoView({ block: "center" }));
  };
  const pick = (target: string) => {
    const el = document.getElementById(target);
    el?.scrollIntoView({ block: "center" });
    el?.animate?.([{ backgroundColor: "#ffe7b8" }, { backgroundColor: "transparent" }], { duration: 1600 });
  };

  /* Blind-Spot Check runs after the brief is on screen, so the user never waits for it. */
  const { id, source, blindSpotSource } = b;
  const open = openDecisions(b).join(",");
  useEffect(() => {
    if (blindSpotSource !== "pending" || running.has(id)) return;
    const list = open ? (open.split(",") as Parameters<typeof requestBlindSpots>[1]) : [];
    if (!list.length) { updateDraft(id, (x) => ({ ...x, blindSpotSource: "live" })); return; }
    running.add(id);
    requestBlindSpots(source, list)
      .then((blindSpots) => updateDraft(id, (x) => ({ ...x, blindSpots, blindSpotSource: "live" })))
      .catch(() => updateDraft(id, (x) => ({ ...x, blindSpots: commonAssumptions(openDecisions(x)), blindSpotSource: "failed" })))
      .finally(() => running.delete(id));
  }, [id, source, blindSpotSource, open]);

  const { settled, total } = settledCount(b);
  const confirmed = b.requirements.filter((r) => r.status === "confirmed");
  const unclear = b.requirements.filter((r) => r.status === "unclear");
  const openDecs = b.decisions.filter((d) => d.status === "missing" || d.status === "unclear");
  const liveQuestions = b.questions.filter((q) => !isAnswered(b, q));
  const sections: [string, string, number | null][] = [
    ...(b.contradictions.length ? [["contradictions", "Contradictions", b.contradictions.filter((c) => !c.resolution.trim()).length] as [string, string, number]] : []),
    ["requirements", "Requirements", b.requirements.length], ["decisions", "Decisions", openDecs.length], ["blind-spots", "Blind spots", b.blindSpots.filter((s) => s.kind === "shared").length || null],
    ["ambiguities", "Vague wording", b.ambiguities.filter((a) => !a.answer.trim()).length], ["deliverables", "Deliverables", b.deliverables.length], ["questions", "Questions", liveQuestions.length], ["message", "Client message", null], ["reply", "Client reply", b.replies.at(-1)?.proposals.filter((p) => p.state === "open").length || null],
  ];
  const assumed = b.blindSpots.filter((s) => s.kind === "shared" && s.include && openDecs.some((d) => d.id === s.decision)).length;
  const sent = (text: string) => updateDraft(b.id, (x) => ({ ...x, sent: text }));
  const copy = (sid: SectionId, what: string) => <CopyButton what={what} text={() => sectionText(b, sid)} />;

  return (
    <>
      <div className="no-print">
        <div className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-x-8 gap-y-4 px-4 pt-5 pb-4 sm:px-6">
            <div className="min-w-0 flex-1 basis-80">
              <h1 className="text-2xl font-bold sm:text-[1.75rem]"><Editable label="Brief title" value={b.title} onChange={(title) => change((x) => ({ ...x, title }))} /></h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <div className="flex gap-1" aria-hidden="true">{b.decisions.filter((d) => d.status !== "not_needed").sort((x, y) => SHADE.indexOf(x.status) - SHADE.indexOf(y.status)).map((d) => <span key={d.id} className={`h-2.5 w-4 rounded-sm sm:w-5 ${d.status === "confirmed" ? "bg-leaf" : d.status === "unclear" ? "bg-mari" : "border border-rasp bg-white"}`} />)}</div>
                <p data-testid="settled"><b>{settled} of {total}</b> key decisions settled</p>
                {b.engine === "basic" && <p className="rounded bg-mari-soft px-2 pt-0.5 text-sm font-semibold">Basic mode, no AI used</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyButton className="btn-main" label="Copy full brief" what="complete brief" text={() => briefText(b)} />
              <button type="button" className="btn-line" onClick={() => download(b)}><Icon name="download" />Download</button>
              <button type="button" className="btn-line hidden sm:inline-flex" onClick={() => window.print()}><Icon name="print" />Print</button>
            </div>
          </div>
        </div>
        <nav aria-label="Brief sections" className="sticky top-0 z-20 border-b border-line bg-white/95">
          <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 py-1.5 sm:px-5">
            {sections.map(([sid, label, n]) => <li key={sid}><a href={`#${sid}`} className={`flex min-h-9 items-center gap-1.5 rounded-md px-2.5 pt-0.5 text-[0.9375rem] font-semibold whitespace-nowrap hover:bg-ink/5 ${sid === "message" ? "bg-mint-soft" : ""}`}>{label}{n !== null && <span className="text-muted tabular-nums">{n}</span>}</a></li>)}
          </ul>
        </nav>
        {saveFailed && <p role="alert" className="bg-blush px-4 py-2 text-center">Your browser could not save this draft. Copy or download it before you leave.</p>}

        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(19rem,25rem)_minmax(0,1fr)] lg:gap-8">
          <div className="flex flex-col gap-4 lg:sticky lg:top-16 lg:max-h-[calc(100dvh-16.5rem)] lg:min-h-80 lg:self-start [&>section]:max-lg:max-h-80">
            <SourcePane brief={b} focus={focus} onPick={pick} onReuse={() => { holdForReuse(b.source); router.push("/"); }} />
            <div className="shrink-0 rounded-xl border-2 border-ink bg-mint-soft px-4 pt-3 pb-4">
              <p className="font-bold">{b.history.length ? "Your next message is ready" : "Your message to the client is ready"}</p>
              <p className="text-[0.9375rem] text-ink-soft">{firstQuestions(b).length} {firstQuestions(b).length === 1 ? "question" : "questions"}{assumed > 0 && ` and ${assumed} ${assumed === 1 ? "assumption" : "assumptions"} to check`}.{blindSpotSource === "pending" && " Still looking for hidden guesses."}</p>
              <div className="mt-2.5 flex gap-2"><CopyButton className="btn-main flex-1" label="Copy" what="message to the client" text={() => messageOf(b)} onCopied={sent} /><a href="#message" className="btn-line flex-1">Read and edit</a></div>
              <a href="#reply" className="mt-2 inline-flex min-h-9 items-center font-bold underline underline-offset-4">Client replied? Paste the reply</a>
            </div>
          </div>

          <div className="min-w-0 space-y-6">
            {b.contradictions.length > 0 && (
              <Section id="contradictions" title="The message disagrees with itself" intro="Ask the client which side is right. You can also record the answer here." action={copy("contradictions", "contradictions")}>
                <ul className="space-y-5">{b.contradictions.map((c, i) => (
                  <li key={c.id} id={c.id} className="flex gap-3 rounded-lg"><StatusMark kind={c.resolution.trim() ? "confirmed" : "conflict"} />
                    <div className="min-w-0 flex-1"><p className="font-semibold">{c.summary}</p>
                      <div className="my-1.5 flex flex-col items-start gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3"><Quote e={c.a} onShow={show} /><span className="font-bold text-rasp">vs</span><Quote e={c.b} onShow={show} /></div>
                      {c.resolvedBy && <div className="mb-1.5"><Quote e={c.resolvedBy} onShow={show} /></div>}
                      <Answer label={`Answer for contradiction ${i + 1}`} placeholder="Type the client's answer" value={c.resolution} onChange={(resolution) => change((x) => ({ ...x, contradictions: x.contradictions.map((y) => (y.id === c.id ? { ...y, resolution, resolvedBy: null } : y)) }))} />
                    </div>
                  </li>))}</ul>
              </Section>)}

            <Section id="requirements" title="What the client asked for" intro="Confirmed means the client wrote it, and code matched the quote. It does not mean the point is final." action={copy("requirements", "requirements")}>
              <Group mark="confirmed" title="Confirmed" n={confirmed.length} empty="Nothing in this message is firm and clear enough to confirm.">{confirmed.map((r) => <RequirementRow key={r.id} r={r} change={change} remove={remove} show={show} />)}</Group>
              {unclear.length > 0 && <Group mark="unclear" title="Unclear" n={unclear.length}>{unclear.map((r) => <RequirementRow key={r.id} r={r} change={change} remove={remove} show={show} />)}</Group>}
              <AddButton onClick={() => change((x) => ({ ...x, requirements: [...x.requirements, { id: newId("req"), text: "", category: "functional", status: "confirmed", evidence: null, note: "", origin: "user" }] }))}>Add a requirement</AddButton>
              <GateLog b={b} show={show} />
            </Section>

            <Section id="decisions" title="Decisions still open" intro="Every project needs these settled before a price or a start date is safe. Type an answer when you get one." action={copy("decisions", "key decisions")}>
              {openDecs.length === 0 && <p>Every key decision is settled.</p>}
              <ul className="divide-y divide-line">{b.decisions.filter((d) => d.status !== "not_needed").sort((x, y) => Number(x.status === "confirmed") - Number(y.status === "confirmed") || DECISION[y.id].weight - DECISION[x.id].weight).map((d) => {
                const info = DECISION[d.id];
                const setAnswer = (answer: string) => change((x) => ({ ...x, decisions: x.decisions.map((y) => (y.id === d.id ? { ...y, answer, origin: "user", status: answer.trim() ? "confirmed" : y.evidence ? "unclear" : "missing" } : y)) }));
                return (
                  <li key={d.id} id={`dec-${d.id}`} className="flex gap-3 py-3.5"><StatusMark kind={d.status as Mark} />
                    <div className="grid min-w-0 flex-1 gap-x-6 gap-y-1.5 md:grid-cols-2">
                      <div className="min-w-0"><p className="font-semibold">{info.label}</p>
                        {d.evidence ? <Quote e={d.evidence} onShow={show} /> : <p className="text-[0.9375rem] text-muted">Not mentioned. {info.why}</p>}
                        {d.status === "confirmed" && d.origin === "client" && d.evidence?.msg && d.note && <p>{d.answer} <span className="text-[0.9375rem] text-muted">{d.note}</span></p>}
                        {d.status === "unclear" && d.note && <p className="mt-0.5 text-[0.9375rem] text-muted">{d.note}</p>}</div>
                      {(d.status !== "confirmed" || d.origin !== "client") && <div className="flex items-start gap-1"><Answer label={`Answer for ${info.label}`} placeholder="To be confirmed" value={d.answer} onChange={setAnswer} />
                        {!d.answer && <button type="button" className="btn-quiet mt-0.5 text-sm whitespace-nowrap" onClick={() => remove(info.label, (x) => ({ ...x, decisions: x.decisions.map((y) => (y.id === d.id ? { ...y, status: "not_needed" } : y)) }))}>Not needed</button>}</div>}
                    </div>
                  </li>);
              })}</ul>
              {b.decisions.some((d) => d.status === "not_needed") && <details className="mt-3 text-[0.9375rem]"><summary className="font-semibold text-muted">Probably not needed for this project</summary>
                <ul className="mt-2 flex flex-wrap gap-2">{b.decisions.filter((d) => d.status === "not_needed").map((d) => <li key={d.id}><button type="button" title={d.note || undefined} className="rounded-md border border-line px-2.5 pt-1 pb-0.5 hover:border-ink" onClick={() => change((x) => ({ ...x, decisions: x.decisions.map((y) => (y.id === d.id ? { ...y, status: "missing" } : y)), questions: x.questions.some((q) => q.related.id === d.id) ? x.questions : [...x.questions, { id: `q-decision-${d.id}`, text: DECISION[d.id].question, why: DECISION[d.id].why, weight: DECISION[d.id].weight, priority: "medium", related: { kind: "decision", id: d.id, label: DECISION[d.id].label }, origin: "client", answer: "" }] }))}>{DECISION[d.id].label}: add back</button></li>)}</ul></details>}
            </Section>

            <BlindSpots b={b} change={change} action={b.blindSpots.some((s) => s.kind === "shared") ? copy("assumptions", "assumptions") : null} />

            <Section id="ambiguities" title="Words that mean different things" intro="Not mistakes. These are words two sensible people could read differently, where the difference changes the work." action={copy("ambiguities", "vague wording")}>
              {b.ambiguities.length === 0 && <p>No vague wording found.</p>}
              <ul className="divide-y divide-line">{b.ambiguities.map((a) => {
                const set = (p: Partial<typeof a>) => change((x) => ({ ...x, ambiguities: x.ambiguities.map((y) => (y.id === a.id ? { ...y, ...p, origin: y.origin === "client" ? "edited" : y.origin } : y)) }));
                const q = b.questions.find((x) => x.related.kind === "ambiguity" && x.related.id === a.id);
                return (
                  <li key={a.id} id={a.id} className="flex gap-3 py-3.5"><StatusMark kind={a.answer.trim() ? "confirmed" : "unclear"} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3">{a.evidence ? <button type="button" onClick={() => show(a.evidence!)} className="text-left font-semibold underline decoration-mari decoration-2 underline-offset-4">“{a.phrase}”</button> : <Editable className="flex-1 font-semibold" label="Vague phrase" value={a.phrase} placeholder="The vague word or phrase" onChange={(phrase) => set({ phrase })} />}<OriginTag o={a.origin} /></div>
                      <Editable className="mt-1" label={`What is uncertain about ${a.phrase}`} value={a.explanation} placeholder="What is uncertain?" onChange={(explanation) => set({ explanation })} />
                      <div className="text-[0.9375rem] text-muted"><Editable label={`Why ${a.phrase} matters`} value={a.why} placeholder="Why does it matter?" onChange={(why) => set({ why })} /></div>
                      {a.meanings.length > 0 && <p className="mt-1 text-[0.9375rem]">Could mean: {a.meanings.map((m, i) => <span key={m}>{i > 0 && ", or "}<b className="font-semibold">{m.replace(/[.]$/, "").replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}</b></span>)}.</p>}
                      {q && !a.answer.trim() && <p className="mt-1 text-[0.9375rem] text-ink-soft">Ask: {q.text}</p>}
                      {a.answeredBy && <div className="mt-1"><Quote e={a.answeredBy} onShow={show} /></div>}
                      <div className="mt-1.5"><Answer label={`Answer for ${a.phrase || "vague phrase"}`} placeholder="What the client means" value={a.answer} onChange={(answer) => change((x) => ({ ...x, ambiguities: x.ambiguities.map((y) => (y.id === a.id ? { ...y, answer, answeredBy: null } : y)) }))} /></div>
                    </div>
                    <RemoveButton what={`“${a.phrase}”`} onClick={() => remove(`“${a.phrase}”`, (x) => ({ ...x, ambiguities: x.ambiguities.filter((y) => y.id !== a.id), questions: x.questions.filter((y) => y.related.id !== a.id) }))} />
                  </li>);
              })}</ul>
              <AddButton onClick={() => change((x) => ({ ...x, ambiguities: [...x.ambiguities, { id: newId("amb"), phrase: "", explanation: "", why: "", meanings: [], evidence: null, origin: "user", answer: "", answeredBy: null }] }))}>Add a vague phrase</AddButton>
            </Section>

            <Section id="deliverables" title="Deliverables checklist" intro="Asked for by the client, and separately, work we suggest that they did not ask for." action={copy("deliverables", "deliverables")}>
              {(["requested", "user", "suggested"] as const).map((basis) => {
                const items = b.deliverables.filter((d) => d.basis === basis);
                if (!items.length && basis !== "requested") return null;
                return <div key={basis} className="mb-4"><h3 className="font-bold">{{ requested: "Asked for by the client", user: "Added by you", suggested: "Suggested, not requested" }[basis]}</h3>
                  {items.length === 0 && <p className="text-muted">The client did not name anything specific to hand over.</p>}
                  <ul className="divide-y divide-line">{items.map((d) => <DeliverableRow key={d.id} d={d} change={change} remove={remove} show={show} />)}</ul></div>;
              })}
              <AddButton onClick={() => change((x) => ({ ...x, deliverables: [...x.deliverables, { id: newId("del"), text: "", category: "build", priority: "medium", basis: "user", evidence: null, done: false, flag: "" }] }))}>Add a deliverable</AddButton>
              {b.suggestions.length > 0 && <div className="mt-4 rounded-lg bg-paper px-4 py-3"><h3 className="font-bold">Ideas to raise with the client</h3><p className="text-sm text-muted">Made by AI. Not part of the brief unless you add them.</p>
                <ul className="mt-2 space-y-2">{b.suggestions.map((s) => <li key={s.id} className="flex items-start justify-between gap-3"><span><b className="font-semibold">{s.text}</b> <span className="text-muted">{s.reason}</span></span>
                  <button type="button" className="btn-quiet shrink-0" onClick={() => change((x) => ({ ...x, suggestions: x.suggestions.filter((y) => y.id !== s.id), deliverables: [...x.deliverables, { id: newId("del"), text: s.text, category: "build", priority: "low", basis: "user", evidence: null, done: false, flag: "" }] }))}><Icon name="plus" />Add</button></li>)}</ul></div>}
            </Section>

            <Section id="questions" title="Questions for the client" intro="Most important first. The top five open questions go into your message." action={copy("questions", "questions")}>
              {b.questions.length === 0 && <p>No questions. Add one if you need to.</p>}
              <ol className="divide-y divide-line">{b.questions.map((q) => <QuestionRow key={q.id} b={b} q={q} change={change} remove={remove} />)}</ol>
              <AddButton onClick={() => change((x) => ({ ...x, questions: [...x.questions, { id: newId("q"), text: "", why: "", weight: 50, priority: "medium", related: { kind: "user", id: "", label: "" }, origin: "user", answer: "" }] }))}>Add a question</AddButton>
            </Section>

            <section id="message" aria-labelledby="message-title" className="rounded-xl border-2 border-ink bg-mint-soft">
              <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5"><div className="max-w-xl"><h2 id="message-title" className="text-xl font-bold">Message for the client</h2><p className="text-ink-soft">What they said, what you would assume, and what only they can decide. You send it yourself.</p></div>
                <CopyButton className="btn-main" label="Copy message" what="client message" text={() => messageOf(b)} onCopied={sent} /></div>
              <div className="m-4 rounded-lg bg-white px-5 py-4 sm:mx-6 sm:mb-3"><Editable label="Message for the client" value={messageOf(b)} onChange={(message) => change((x) => ({ ...x, message }))} /></div>
              <p className="min-h-11 px-4 pb-3 text-[0.9375rem] text-ink-soft sm:px-6">{b.message === null ? "This updates when you edit the brief. Once you type here, it keeps your version." : <>You edited this message, so it no longer updates. <button type="button" className="font-bold underline" onClick={() => remove("your edited message", (x) => ({ ...x, message: null }))}>Rebuild it from the brief</button>{b.message !== readBack(b) && "."}</>}</p>
            </section>

            <ReplySection b={b} change={change} act={act} show={show} />
          </div>
        </div>

        {undo && <div role="status" className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-lg bg-ink py-2 pr-2 pl-4 text-white shadow-lg"><span className="truncate">{undo.what}</span>
          <button type="button" className="btn shrink-0 text-mari hover:bg-white/10" onClick={() => { const { before } = undo; change((x) => ({ ...before, blindSpots: x.blindSpots, blindSpotSource: x.blindSpotSource })); }}><Icon name="undo" />Undo</button></div>}
      </div>
      <div className="print-only hidden">{briefText(b)}</div>
    </>
  );
}

function download(b: Brief) {
  const url = URL.createObjectURL(new Blob([`${briefText(b)}\n---\n\n## Message for the client\n\n${messageOf(b)}\n`], { type: "text/markdown;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${b.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "brief"}.md` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Section({ id, title, intro, action, children }: { id: string; title: string; intro: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="rounded-xl border border-line bg-white px-4 py-4 sm:px-6 sm:py-5">
      <div className="mb-3 flex items-start justify-between gap-3"><div className="max-w-xl"><h2 id={`${id}-title`} className="text-xl font-bold">{title}</h2><p className="text-[0.9375rem] text-muted">{intro}</p></div><div className="shrink-0">{action}</div></div>
      {children}
    </section>
  );
}
const Group = ({ mark, title, n, empty, children }: { mark: Mark; title: string; n: number; empty?: string; children: React.ReactNode }) => (
  <div className="mb-4"><h3 className="flex items-center gap-2 border-b border-line pb-1.5 font-bold"><StatusMark kind={mark} />{title} <span className="font-normal text-muted tabular-nums">{n}</span></h3>{n === 0 && empty ? <p className="py-3 text-muted">{empty}</p> : <ul className="divide-y divide-line">{children}</ul>}</div>
);
const OriginTag = ({ o }: { o: Origin }) => (o === "client" ? null : <span className="rounded bg-ink/8 px-1.5 pt-0.5 text-xs font-semibold text-ink-soft">{o === "user" ? "Added by you" : "Edited by you"}</span>);
export const Quote = ({ e, onShow }: { e: Evidence; onShow: (e: Evidence) => void }) => (
  <button type="button" data-testid="quote" onClick={() => onShow(e)} title={e.msg ? "Show in the client’s reply" : "Show in the original request"} className="flex max-w-full items-start gap-1.5 text-left text-[0.9375rem] text-ink-soft hover:text-ink hover:underline"><span className="pt-1 text-muted"><Icon name="quote" size={14} /></span><span className="min-w-0 break-words">{e.quote}</span></button>
);
const Answer = ({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) => (
  <input value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder} className="h-10 w-full min-w-0 rounded-md border border-line bg-paper px-3 pt-0.5 placeholder:text-muted hover:border-muted focus:border-ink focus:bg-white" />
);
type Remove = (what: string, f: (b: Brief) => Brief) => void;

function RequirementRow({ r, change, remove, show }: { r: Requirement; change: Change; remove: Remove; show: (e: Evidence) => void }) {
  const set = (p: Partial<Requirement>) => change((x) => ({ ...x, requirements: x.requirements.map((y) => (y.id === r.id ? { ...y, ...p } : y)) }));
  return (
    <li id={r.id} data-testid="requirement" className="flex gap-2 py-3">
      <div className="min-w-0 flex-1">
        <Editable label="Requirement" value={r.text} placeholder="Describe the requirement" onChange={(text) => set({ text, origin: r.origin === "user" ? "user" : "edited" })} />
        {r.evidence && <Quote e={r.evidence} onShow={show} />}
        {r.note && <p className="text-[0.9375rem] text-muted">{r.note}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {r.status === "unclear" && <button type="button" className="btn-quiet -ml-2 min-h-8 text-sm" onClick={() => set({ status: "confirmed", origin: r.origin === "user" ? "user" : "edited", note: "You marked this as settled." })}><Icon name="check" size={16} />Mark as settled</button>}
          <OriginTag o={r.origin} /></div>
      </div>
      <Select label="Category" value={r.category} options={CATEGORY_LABEL} onChange={(category) => set({ category })} />
      <RemoveButton what={r.text || "requirement"} onClick={() => remove("a requirement", (x) => ({ ...x, requirements: x.requirements.filter((y) => y.id !== r.id) }))} />
    </li>
  );
}

const DELIVERABLE_LABEL: Record<Deliverable["category"], string> = { design: "Design", build: "Build", content: "Content", integration: "Connections", testing: "Testing", launch: "Launch" };
function DeliverableRow({ d, change, remove, show }: { d: Deliverable; change: Change; remove: Remove; show: (e: Evidence) => void }) {
  const set = (p: Partial<Deliverable>) => change((x) => ({ ...x, deliverables: x.deliverables.map((y) => (y.id === d.id ? { ...y, ...p } : y)) }));
  return (
    <li data-testid="deliverable" className="flex items-start gap-3 py-3">
      <input type="checkbox" checked={d.done} onChange={(e) => set({ done: e.target.checked })} aria-label={`Done: ${d.text}`} className="mt-0.5 size-6 shrink-0 cursor-pointer accent-leaf" />
      <div className={`min-w-0 flex-1 ${d.done ? "text-muted line-through" : ""}`}>
        <Editable label="Deliverable" value={d.text} placeholder="What will you hand over?" onChange={(text) => set({ text })} />
        {d.evidence && <Quote e={d.evidence} onShow={show} />}
        {d.flag && <p className="mt-1 rounded bg-mari-soft px-2.5 py-1 text-[0.9375rem]">{d.flag} <button type="button" className="font-bold underline" onClick={() => set({ flag: "" })}>Checked, keep it</button></p>}
      </div>
      <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row"><Select label="Category" value={d.category} options={DELIVERABLE_LABEL} onChange={(category) => set({ category })} /><Select label="Priority" value={d.priority} options={{ high: "High", medium: "Medium", low: "Low" }} onChange={(priority) => set({ priority })} /></div>
      <RemoveButton what={d.text || "deliverable"} onClick={() => remove("a deliverable", (x) => ({ ...x, deliverables: x.deliverables.filter((y) => y.id !== d.id) }))} />
    </li>
  );
}

const RANK = { high: 3, medium: 2, low: 1 } as const;
function QuestionRow({ b, q, change, remove }: { b: Brief; q: Question; change: Change; remove: Remove }) {
  const answered = isAnswered(b, q);
  const assumed = !answered && isAssumed(b, q);
  const first = firstQuestions(b).some((x) => x.id === q.id);
  const set = (p: Partial<Question>) => change((x) => ({ ...x, questions: x.questions.map((y) => (y.id === q.id ? { ...y, ...p, origin: y.origin === "client" && p.text !== undefined ? "edited" : y.origin } : y)) }));
  return (
    <li data-testid="question" className="flex gap-2 py-3">
      <div className={`min-w-0 flex-1 ${answered ? "text-muted" : ""}`}>
        <div className={answered ? "line-through" : first ? "font-semibold" : ""}><Editable label="Question" value={q.text} placeholder="What do you need to know?" onChange={(text) => set({ text })} /></div>
        <div className="text-[0.9375rem] text-muted"><Editable label="Why it matters" value={q.why} placeholder="Why does it matter?" onChange={(why) => set({ why })} /></div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <Select label="Priority" value={q.priority} options={{ high: `${PRIORITY_LABEL.high} priority`, medium: "Medium priority", low: "Low priority" }}
            onChange={(priority) => change((x) => ({ ...x, questions: x.questions.map((y) => (y.id === q.id ? { ...y, priority } : y)).sort((m, n) => RANK[n.priority] - RANK[m.priority] || n.weight - m.weight) }))} />
          {q.related.label && <span className="text-muted">About: {q.related.label}</span>}
          {answered ? <b className="text-leaf">Answered</b> : assumed ? <b className="text-leaf">Covered by an assumption in the message</b> : first ? <b className="text-leaf">In the client message</b> : null}
          <OriginTag o={q.origin} />
        </div>
      </div>
      <RemoveButton what="question" onClick={() => remove("a question", (x) => ({ ...x, questions: x.questions.filter((y) => y.id !== q.id) }))} />
    </li>
  );
}

const CHECK_LABEL = { found: "Quote not found", added: "Something was added", vague: "Vague word", firm: "Not firm", conflict: "Contradiction", instruction: "Looks like an instruction" } as const;
function GateLog({ b, show }: { b: Brief; show: (e: Evidence) => void }) {
  if (!b.caught.length && !b.unused.length) return null;
  return (
    <div className="mt-4 space-y-2 border-t border-line pt-3 text-[0.9375rem]">
      {b.caught.length > 0 && <details><summary className="font-semibold">Our code changed or rejected {b.caught.length} of the AI’s claims</summary>
        <ul className="mt-2 space-y-2 rounded-lg bg-paper px-4 py-3">{b.caught.map((c, i) => <li key={i}><b className="font-semibold">{CHECK_LABEL[c.check]}:</b> {c.claim} <span className="text-muted">{c.result}</span></li>)}</ul></details>}
      {b.unused.length > 0 && <details><summary className="font-semibold">{b.unused.length === 1 ? "1 sentence was" : `${b.unused.length} sentences were`} not used anywhere</summary>
        <ul className="mt-2 space-y-1.5 rounded-lg bg-paper px-4 py-3">{b.unused.map((u) => <li key={u.start}><Quote e={u} onShow={show} /></li>)}</ul></details>}
    </div>
  );
}
