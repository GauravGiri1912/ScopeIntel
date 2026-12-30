"use client";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiError, sendAnswers } from "@/lib/client-api";
import { AGREE, DISAGREE } from "@/lib/reply";
import type { Answers, ClientPage, ClientView } from "@/lib/server/projects";

import { AgreeDone, AgreeForm } from "./agree-form";
import { ContactLink } from "./whatsapp";

type Entry = { mode: "option" | "own" | "unsure"; text: string };
const filled = (e?: Entry) => !!e && (e.mode === "unsure" || e.text.trim() !== "");

/** The only page a client sees. No account, no technical words, and one tap for most answers. */
export function ClientForm({ token, view }: { token: string; view: ClientView }) {
  const [sent, setSent] = useState<Answers | null>(view.state === "answered" ? view.answers : null);
  return (
    <main id="main" className="mx-auto min-h-dvh max-w-2xl px-4 pt-8 pb-28 sm:pt-14">
      {view.state === "gone" ? <Gone /> : view.page.agree ? (sent ? <AgreeDone page={view.page} agree={view.page.agree} answers={sent} /> : <AgreeForm token={token} page={view.page} agree={view.page.agree} onSent={setSent} />)
        : sent ? <Thanks page={view.page} answers={sent} /> : <Form token={token} page={view.page} onSent={setSent} />}
      {view.state !== "gone" && view.page.contact && <ContactLink digits={view.page.contact} from={view.page.from} title={view.page.title} />}
      <p className="mt-12 text-center text-sm text-muted">Sent with ScopeIntel</p>
    </main>
  );
}

const Gone = () => <div className="card px-6 py-14 text-center"><h1 className="text-3xl font-extrabold">This link is no longer open</h1><p className="mx-auto mt-3 max-w-md text-soft">It may have been replaced by a newer one. Please ask the person who sent it for a new link.</p></div>;

function Thanks({ page, answers }: { page: ClientPage; answers: Answers }) {
  const items = [...page.questions, ...page.assumptions.map((a) => ({ ...a, text: `We assumed: ${a.text}` }))];
  return (
    <div><span className="pop grid size-14 place-items-center rounded-full bg-mint"><Check size={30} strokeWidth={3} aria-hidden="true" /></span>
      <h1 className="mt-5 text-4xl font-extrabold">Thank you. Your answers are in.</h1>
      <p className="mt-3 text-lg text-soft">{page.from || "The person who sent this"} can see them now. If you want to change something, just write to them.</p>
      <h2 className="mt-9 text-xl font-bold">What you answered</h2>
      <dl className="card mt-3 divide-y divide-line px-5">{items.flatMap((q) => { const a = answers.answers.find((x) => x.id === q.id); return a && (a.unsure || a.text) ? [<div key={q.id} className="py-4"><dt className="text-soft">{q.text}</dt><dd className="mt-1 font-semibold">{a.unsure ? "Not sure yet" : a.text}</dd></div>] : []; })}
        {answers.extra && <div className="py-4"><dt className="text-soft">Anything else</dt><dd className="mt-1 font-semibold whitespace-pre-wrap">{answers.extra}</dd></div>}</dl></div>
  );
}

function Form({ token, page, onSent }: { token: string; page: ClientPage; onSent: (a: Answers) => void }) {
  const key = `scopeintel:answers:${token.slice(0, 10)}`;
  const [answers, setAnswers] = useState<Record<string, Entry>>({});
  const [extra, setExtra] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // A half-filled page survives a closed tab, on this device only.
  useEffect(() => {
    let saved: { answers?: Record<string, Entry>; extra?: string } = {};
    try { saved = JSON.parse(localStorage.getItem(key) ?? "{}"); } catch { /* nothing saved */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot know what this browser has saved
    setAnswers(saved.answers ?? {}); setExtra(saved.extra ?? ""); setReady(true);
  }, [key]);
  useEffect(() => { if (ready) try { localStorage.setItem(key, JSON.stringify({ answers, extra })); } catch { /* storage is full */ } }, [ready, answers, extra, key]);

  const set = (id: string, e: Entry) => { setAnswers((a) => ({ ...a, [id]: e })); setError(""); };
  const guesses = page.assumptions.length, total = page.questions.length + guesses;
  // Saying no to a guess is an answer, also without a reason.
  const isNo = (id: string) => answers[id]?.mode === "own" && page.assumptions.some((a) => a.id === id);
  const done = [...page.questions, ...page.assumptions].filter(({ id }) => filled(answers[id]) || isNo(id)).length;
  const asks = page.questions.length;
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    // "Something else" with nothing written would be lost without a word.
    const empty = page.questions.findIndex((q) => q.options.length > 0 && answers[q.id]?.mode === "own" && !answers[q.id].text.trim());
    if (empty >= 0) return setError(`Question ${empty + 1}: you picked “Something else”. Please write your answer, or pick another one.`);
    const out: Answers = {
      answers: [...page.questions, ...page.assumptions].flatMap(({ id }) => { const a = answers[id]; if (isNo(id) && !a.text.trim()) return [{ id, text: DISAGREE, unsure: false }]; return filled(a) ? [{ id, text: a.mode === "unsure" ? "" : a.text.trim(), unsure: a.mode === "unsure" }] : []; }),
      extra: extra.trim(),
    };
    if (!out.answers.length && !out.extra) return setError("Please answer at least one question first.");
    setBusy(true);
    try { await sendAnswers(token, out); try { localStorage.removeItem(key); } catch { /* fine */ } onSent(out); scrollTo({ top: 0 }); }
    catch (x) { setError(x instanceof ApiError ? x.message : "Something went wrong. Please try again."); setBusy(false); }
  };

  return (
    <form onSubmit={send}>
      <h1 className="text-4xl leading-[1.05] font-extrabold sm:text-5xl">{page.from ? `${page.from} has` : "You have"} {asks === 1 ? "one quick question" : asks ? `${asks} quick questions` : "a few points to check"}</h1>
      <p className="mt-4 text-lg text-soft">About <b className="font-semibold text-ink">{page.title}</b>. Tap an answer or write your own. Skip anything you like, and “Not sure yet” is a fine answer.{asks > 0 && guesses > 0 && ` At the end ${guesses === 1 ? "is one yes or no check" : `are ${guesses} yes or no checks`}.`}</p>
      <ol className="mt-8 space-y-4">{page.questions.map((q, i) => <Question key={q.id} n={i + 1} q={q} value={answers[q.id]} onChange={(e) => set(q.id, e)} disabled={!ready || busy} />)}</ol>

      {page.assumptions.length > 0 && <fieldset className="mt-10"><legend className="font-display text-2xl font-bold">Is this right?</legend><p className="mt-1 text-soft">This is how we would normally do it. Change anything that does not fit.</p>
        <ul className="card mt-4 divide-y divide-line px-5">{page.assumptions.map((a) => {
          const v = answers[a.id];
          return <li key={a.id} className="py-4"><p className="font-semibold">{a.text}</p>
            <div className="mt-2.5 flex flex-wrap gap-2"><Choice name={a.id} on={v?.mode === "option"} onPick={() => set(a.id, { mode: "option", text: AGREE })} disabled={!ready || busy} small>Yes, that is fine</Choice><Choice name={a.id} on={v?.mode === "own"} onPick={() => set(a.id, { mode: "own", text: "" })} disabled={!ready || busy} small>No, change it</Choice></div>
            {v?.mode === "own" && <input autoFocus value={v.text} maxLength={500} onChange={(e) => set(a.id, { mode: "own", text: e.target.value })} aria-label={`What should it be instead of: ${a.text}`} placeholder="What should it be instead? You can also leave this empty." className="field mt-2.5" />}</li>;
        })}</ul></fieldset>}

      <label htmlFor="extra" className="mt-10 block font-display text-2xl font-bold">Anything else, or anything that changed?</label>
      <textarea id="extra" value={extra} disabled={!ready || busy} onChange={(e) => setExtra(e.target.value)} rows={3} maxLength={3000} placeholder="Optional" className="field mt-3" />
      {error && <p role="alert" className="mt-4 rounded-xl bg-stop-soft px-4 py-3 font-semibold">{error}</p>}
      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white"><div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-3">
        <div className="min-w-0 flex-1"><p className="text-sm font-semibold" aria-live="polite">{done} of {total} answered</p><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full rounded-full bg-good transition-[width] duration-300" style={{ width: `${(done / Math.max(total, 1)) * 100}%` }} /></div></div>
        <button type="submit" className="btn-main px-6" disabled={!ready || busy}>{busy ? "Sending" : "Send answers"}</button></div></div>
    </form>
  );
}

function Choice({ name, on, onPick, children, disabled, small }: { name: string; on: boolean; onPick: () => void; children: React.ReactNode; disabled: boolean; small?: boolean }) {
  return (
    <label className={`relative flex min-h-12 items-center gap-3 rounded-ctl border px-3.5 py-2.5 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-stop ${small ? "" : "w-full"} ${on ? "border-ink bg-ink text-white" : "border-line-2/70 bg-white hover:border-ink"}`}>
      <input type="radio" name={name} checked={on} onChange={onPick} disabled={disabled} className="absolute inset-0 cursor-pointer opacity-0" />
      <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? "border-marker bg-marker text-ink" : "border-line-2"}`}>{on && <Check size={13} strokeWidth={4} />}</span><span className="font-semibold">{children}</span>
    </label>
  );
}

function Question({ n, q, value, onChange, disabled }: { n: number; q: ClientPage["questions"][number]; value?: Entry; onChange: (e: Entry) => void; disabled: boolean }) {
  const free = q.options.length === 0;
  return (
    <li><fieldset className="card p-5 sm:p-6"><legend className="sr-only">Question {n}: {q.text}</legend>
      <p className="flex gap-3 font-display text-xl leading-snug font-bold sm:text-[1.4rem]"><span aria-hidden="true" className="text-line-2 tabular-nums">{n}</span><span aria-hidden="true">{q.text}</span></p>
      {q.context && <p className="mt-2 text-[0.9375rem] text-soft">You wrote: <span className="said text-ink">{q.context}</span></p>}
      <div className="mt-4 space-y-2">
        {q.options.map((o) => <Choice key={o} name={q.id} on={value?.mode === "option" && value.text === o} onPick={() => onChange({ mode: "option", text: o })} disabled={disabled}>{o}</Choice>)}
        {!free && <Choice name={q.id} on={value?.mode === "own"} onPick={() => onChange({ mode: "own", text: "" })} disabled={disabled}>Something else</Choice>}
        {(free || value?.mode === "own") && <textarea autoFocus={!free} rows={2} maxLength={1000} disabled={disabled} value={value?.mode === "own" ? value.text : ""} onChange={(e) => onChange({ mode: "own", text: e.target.value })} aria-label={`Your answer to: ${q.text}`} placeholder="Write it in your own words" className="field" />}
        <Choice name={q.id} on={value?.mode === "unsure"} onPick={() => onChange({ mode: "unsure", text: "" })} disabled={disabled}>Not sure yet</Choice>
      </div></fieldset></li>
  );
}
