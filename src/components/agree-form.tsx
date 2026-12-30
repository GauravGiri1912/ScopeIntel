"use client";
/** The client's page for one version of the brief: read it, then say yes or say what should change. */
import { Check } from "lucide-react";
import { useState } from "react";
import { ApiError, sendAnswers } from "@/lib/client-api";
import type { Answers, ClientPage } from "@/lib/server/projects";

type Agree = NonNullable<ClientPage["agree"]>;
export function AgreeForm({ token, page, agree, onSent }: { token: string; page: ClientPage; agree: Agree; onSent: (a: Answers) => void }) {
  const [name, setName] = useState(""), [note, setNote] = useState("");
  const [no, setNo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (ok: boolean) => {
    if (name.trim().length < 2) return setError("Please write your name first.");
    if (!ok && !note.trim()) return setError("Please write what should be different.");
    const out: Answers = { answers: [], extra: ok ? "" : note.trim(), agree: { ok, name: name.trim() } };
    setBusy(true); setError("");
    try { await sendAnswers(token, out); onSent(out); scrollTo({ top: 0 }); }
    catch (x) { setError(x instanceof ApiError ? x.message : "Something went wrong. Please try again."); setBusy(false); }
  };
  return (
    <div>
      <h1 className="text-4xl leading-[1.05] font-extrabold sm:text-5xl">Do you agree with this?</h1>
      <p className="mt-4 text-lg text-soft">{page.from ? `${page.from} wrote down` : "This is"} what will be built for <b className="font-semibold text-ink">{page.title}</b>. Please read it before the work starts.</p>
      {agree.changes.length > 0 && <section className="mt-7 rounded-card bg-ask-soft px-5 py-4"><h2 className="text-xl font-bold">New since you last agreed</h2><ul className="mt-2 list-disc space-y-1.5 pl-5">{agree.changes.map((c) => <li key={c} className="break-words">{c}</li>)}</ul></section>}
      <Lines agree={agree} />
      <form className="card mt-8 p-5 sm:p-6" onSubmit={(e) => { e.preventDefault(); void send(!no); }}>
        <label className="font-semibold">Your name<input value={name} maxLength={80} autoComplete="name" onChange={(e) => { setName(e.target.value); setError(""); }} className="field mt-1 block font-normal" /></label>
        {no && <label className="mt-4 block font-semibold">What should be different?<textarea autoFocus rows={4} value={note} maxLength={3000} onChange={(e) => { setNote(e.target.value); setError(""); }} className="field mt-1 block font-normal" /></label>}
        {error && <p role="alert" className="mt-4 rounded-xl bg-stop-soft px-4 py-3 font-semibold">{error}</p>}
        <div className="mt-5 flex flex-wrap gap-2">{no ? <><button type="submit" className="btn-main px-6" disabled={busy}>{busy ? "Sending" : "Send"}</button><button type="button" className="btn-line" disabled={busy} onClick={() => { setNo(false); setError(""); }}>Back</button></>
          : <><button type="submit" className="btn-main px-6" disabled={busy}><Check size={19} aria-hidden="true" />{busy ? "Sending" : "Yes, I agree"}</button><button type="button" className="btn-line" disabled={busy} onClick={() => { setNo(true); setError(""); }}>Something should change</button></>}</div>
        <p className="mt-4 text-sm text-soft">Your name, your answer and today’s date are saved. This is a shared note, not a signed contract.</p>
      </form>
    </div>
  );
}
const Lines = ({ agree }: { agree: Agree }) => (
  <div className="card mt-7 space-y-6 px-5 py-6 sm:px-7"><p className="text-soft">Version {agree.n}{agree.price && <>, price: <b className="text-ink">{agree.price}</b></>}</p>
    {agree.groups.map((g) => <section key={g.title}><h2 className="border-b-2 border-ink pb-1 text-xl font-bold">{g.title}</h2><ul className="divide-y divide-line">{g.lines.map((l, i) => <li key={i} className="py-2.5 break-words">{l.label && <span className="block text-[0.9375rem] text-soft">{l.label}</span>}<span className={l.label ? "font-semibold" : ""}>{l.text}</span></li>)}</ul></section>)}</div>
);
export function AgreeDone({ page, agree, answers }: { page: ClientPage; agree: Agree; answers: Answers }) {
  const ok = answers.agree?.ok, who = page.from || "The person who sent this";
  return (
    <div><span className="pop grid size-14 place-items-center rounded-full bg-mint"><Check size={30} strokeWidth={3} aria-hidden="true" /></span>
      <h1 className="mt-5 text-4xl font-extrabold">{ok ? "Thank you. You agreed." : "Thank you. Your note is in."}</h1>
      <p className="mt-3 text-lg text-soft">{ok ? `${who} can see it now. You can come back to this page to read what you agreed to. If you want something else later, just write to them.` : `${who} can see it now and will send you a new version.`}</p>
      {!ok && <p className="mt-5 rounded-xl bg-white px-5 py-4 break-words whitespace-pre-wrap">{answers.extra}</p>}
      {answers.agree && <p className="mt-5 font-semibold">{answers.agree.name}, version {agree.n}</p>}
      <Lines agree={agree} /></div>
  );
}
