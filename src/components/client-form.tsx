"use client";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiError, sendAnswers } from "@/lib/client-api";
import { WORDS, type Lang, type Lines } from "@/lib/hindi";
import { AGREE, DISAGREE } from "@/lib/reply";
import type { Answers, ClientPage, ClientView } from "@/lib/server/projects";

import { AgreeDone, AgreeForm } from "./agree-form";
import { ContactLink } from "./whatsapp";

type Entry = { mode: "option" | "own" | "unsure"; text: string };
const filled = (e?: Entry) => !!e && (e.mode === "unsure" || e.text.trim() !== "");

/** The only page a client sees. No account, no technical words, and one tap for most answers. */
export function ClientForm({ token, view }: { token: string; view: ClientView }) {
  const [sent, setSent] = useState<Answers | null>(view.state === "answered" ? view.answers : null);
  const hindi = view.state !== "gone" && !view.page.agree ? view.page.hi : undefined;
  const [lang, setLang] = useState<Lang>(view.state === "answered" && hindi ? (view.answers.lang ?? "en") : "en");
  const say: Say = { lang, w: WORDS[lang], t: (text) => (lang === "hi" ? hindi?.[text] ?? text : text) };
  return (
    <main id="main" lang={lang} className="mx-auto min-h-dvh max-w-2xl px-4 pt-8 pb-28 sm:pt-14">
      {hindi && <div className="mb-8"><div role="group" aria-label="Language / भाषा" className="inline-flex rounded-ctl border border-line-2/70 bg-white p-1">{(["en", "hi"] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={`min-h-11 rounded-lg px-5 font-semibold ${lang === l ? "bg-ink text-white" : "hover:bg-canvas"}`}>{l === "en" ? "English" : "हिन्दी"}</button>)}</div>
        {lang === "hi" && <p className="mt-2 text-sm text-soft">सवालों का अनुवाद अपने आप हुआ है। फ़र्क लगे, तो छोटे अक्षरों वाली English ही सही मानें।</p>}</div>}
      {view.state === "gone" ? <Gone /> : view.page.agree ? (sent ? <AgreeDone page={view.page} agree={view.page.agree} answers={sent} /> : <AgreeForm token={token} page={view.page} agree={view.page.agree} onSent={setSent} />)
        : sent ? <Thanks say={say} page={view.page} answers={sent} /> : <Form say={say} hindi={hindi} token={token} page={view.page} onSent={setSent} />}
      {view.state !== "gone" && view.page.contact && <ContactLink digits={view.page.contact} from={view.page.from} title={view.page.title} lang={lang} />}
      <p className="mt-12 text-center text-sm text-muted">Sent with ScopeIntel</p>
    </main>
  );
}

/** The page's own words, and a line of this project, in the language the client chose. */
interface Say { lang: Lang; w: (typeof WORDS)[Lang]; t: (text: string) => string }
/** The English stays in sight, because it is what the answer is stored as. */
const Original = ({ text, hindi, on }: { text: string; hindi: string; on?: boolean }) => (text === hindi ? null : <span lang="en" className={`mt-0.5 block font-sans text-sm font-normal tracking-normal ${on ? "text-white/85" : "text-soft"}`}>{text}</span>);

const Gone = () => <div className="card px-6 py-14 text-center"><h1 className="text-3xl font-extrabold">This link is no longer open</h1><p className="mx-auto mt-3 max-w-md text-soft">It may have been replaced by a newer one. Please ask the person who sent it for a new link.</p></div>;

function Thanks({ say: { w, t }, page, answers }: { say: Say; page: ClientPage; answers: Answers }) {
  const items = [...page.questions.map((q) => ({ id: q.id, text: t(q.text) })), ...page.assumptions.map((a) => ({ id: a.id, text: w.assumed(t(a.text)) }))];
  const answer = (text: string) => (text === AGREE ? w.yes : text === DISAGREE ? w.refused : t(text));
  return (
    <div><span className="pop grid size-14 place-items-center rounded-full bg-mint"><Check size={30} strokeWidth={3} aria-hidden="true" /></span>
      <h1 className="mt-5 text-4xl font-extrabold">{w.thanks}</h1>
      <p className="mt-3 text-lg text-soft">{w.seen(page.from)}</p>
      <h2 className="mt-9 text-xl font-bold">{w.answered}</h2>
      <dl className="card mt-3 divide-y divide-line px-5">{items.flatMap((q) => { const a = answers.answers.find((x) => x.id === q.id); return a && (a.unsure || a.text) ? [<div key={q.id} className="py-4"><dt className="text-soft">{q.text}</dt><dd className="mt-1 font-semibold">{a.unsure ? w.unsure : answer(a.text)}</dd></div>] : []; })}
        {answers.extra && <div className="py-4"><dt className="text-soft">{w.more}</dt><dd className="mt-1 font-semibold whitespace-pre-wrap">{answers.extra}</dd></div>}</dl></div>
  );
}

function Form({ say, hindi, token, page, onSent }: { say: Say; hindi?: Lines; token: string; page: ClientPage; onSent: (a: Answers) => void }) {
  const { w, t, lang } = say;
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
    if (empty >= 0) return setError(w.empty(empty + 1));
    const out: Answers = {
      answers: [...page.questions, ...page.assumptions].flatMap(({ id }) => { const a = answers[id]; if (isNo(id) && !a.text.trim()) return [{ id, text: DISAGREE, unsure: false }]; return filled(a) ? [{ id, text: a.mode === "unsure" ? "" : a.text.trim(), unsure: a.mode === "unsure" }] : []; }),
      extra: extra.trim(),
      ...(hindi && lang === "hi" ? { lang } : {}),
    };
    if (!out.answers.length && !out.extra) return setError(w.none);
    setBusy(true);
    try { await sendAnswers(token, out); try { localStorage.removeItem(key); } catch { /* fine */ } onSent(out); scrollTo({ top: 0 }); }
    catch (x) { setError(x instanceof ApiError ? (w.errors[x.code] ?? (lang === "hi" ? w.failed : x.message)) : w.failed); setBusy(false); }
  };

  return (
    <form onSubmit={send}>
      <h1 className={`text-4xl font-extrabold sm:text-5xl ${lang === "hi" ? "leading-[1.3]" : "leading-[1.05]"}`}>{w.heading(page.from, asks, guesses)}</h1>
      <p className="mt-4 text-lg text-soft">{w.about[0]}<b className="font-semibold text-ink">{page.title}</b>{w.about[1]}{asks > 0 && guesses > 0 && w.atEnd(guesses)}</p>
      <ol className="mt-8 space-y-4">{page.questions.map((q, i) => <Question key={q.id} say={say} n={i + 1} q={q} value={answers[q.id]} onChange={(e) => set(q.id, e)} disabled={!ready || busy} />)}</ol>

      {page.assumptions.length > 0 && <fieldset className="mt-10"><legend className="font-display text-2xl font-bold">{w.right}</legend><p className="mt-1 text-soft">{w.rightIntro}</p>
        <ul className="card mt-4 divide-y divide-line px-5">{page.assumptions.map((a) => {
          const v = answers[a.id];
          return <li key={a.id} className="py-4"><p className="font-semibold">{t(a.text)}<Original text={a.text} hindi={t(a.text)} /></p>
            <div className="mt-2.5 flex flex-wrap gap-2"><Choice name={a.id} on={v?.mode === "option"} onPick={() => set(a.id, { mode: "option", text: AGREE })} disabled={!ready || busy} small>{w.yes}</Choice><Choice name={a.id} on={v?.mode === "own"} onPick={() => set(a.id, { mode: "own", text: "" })} disabled={!ready || busy} small>{w.no}</Choice></div>
            {v?.mode === "own" && <input autoFocus value={v.text} maxLength={500} onChange={(e) => set(a.id, { mode: "own", text: e.target.value })} aria-label={w.instead(t(a.text))} placeholder={w.insteadHint} className="field mt-2.5" />}</li>;
        })}</ul></fieldset>}

      <label htmlFor="extra" className="mt-10 block font-display text-2xl font-bold">{w.extra}</label>
      <textarea id="extra" value={extra} disabled={!ready || busy} onChange={(e) => setExtra(e.target.value)} rows={3} maxLength={3000} placeholder={w.optional} className="field mt-3" />
      {error && <p role="alert" className="mt-4 rounded-xl bg-stop-soft px-4 py-3 font-semibold">{error}</p>}
      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white"><div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-3">
        <div className="min-w-0 flex-1"><p className="text-sm font-semibold" aria-live="polite">{w.progress(done, total)}</p><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full rounded-full bg-good transition-[width] duration-300" style={{ width: `${(done / Math.max(total, 1)) * 100}%` }} /></div></div>
        <button type="submit" className="btn-main px-6" disabled={!ready || busy}>{busy ? w.sending : w.send}</button></div></div>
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

function Question({ say: { w, t }, n, q, value, onChange, disabled }: { say: Say; n: number; q: ClientPage["questions"][number]; value?: Entry; onChange: (e: Entry) => void; disabled: boolean }) {
  const free = q.options.length === 0;
  return (
    <li><fieldset className="card p-5 sm:p-6"><legend className="sr-only">{w.question(n, t(q.text))}</legend>
      <p className="flex gap-3 font-display text-xl leading-snug font-bold sm:text-[1.4rem]"><span aria-hidden="true" className="text-line-2 tabular-nums">{n}</span><span aria-hidden="true">{t(q.text)}<Original text={q.text} hindi={t(q.text)} /></span></p>
      {q.context && <p className="mt-2 text-[0.9375rem] text-soft">{w.wrote} <span className="said text-ink">{q.context}</span></p>}
      <div className="mt-4 space-y-2">
        {q.options.map((o) => <Choice key={o} name={q.id} on={value?.mode === "option" && value.text === o} onPick={() => onChange({ mode: "option", text: o })} disabled={disabled}>{t(o)}<Original text={o} hindi={t(o)} on={value?.mode === "option" && value.text === o} /></Choice>)}
        {!free && <Choice name={q.id} on={value?.mode === "own"} onPick={() => onChange({ mode: "own", text: "" })} disabled={disabled}>{w.other}</Choice>}
        {(free || value?.mode === "own") && <textarea autoFocus={!free} rows={2} maxLength={1000} disabled={disabled} value={value?.mode === "own" ? value.text : ""} onChange={(e) => onChange({ mode: "own", text: e.target.value })} aria-label={w.answerTo(t(q.text))} placeholder={w.ownWords} className="field" />}
        <Choice name={q.id} on={value?.mode === "unsure"} onPick={() => onChange({ mode: "unsure", text: "" })} disabled={disabled}>{w.unsure}</Choice>
      </div></fieldset></li>
  );
}
