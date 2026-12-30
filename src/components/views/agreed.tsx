"use client";
/** Agreeing on a version of the brief, and deciding what happens to wishes that come after it. */
import { ExternalLink, Link2 } from "lucide-react";
import { useState } from "react";
import { baseline, changeNote, CHOICE, decideRequest, diffLines, doubtful, GROUP_LABEL, latest, recordAnswer, saveVersion, setVersion, sinceAgreed, snapshot, tellChange, VERDICT, type Choice, type LineChange, type Verdict } from "@/lib/agreed";
import { ApiError, closeLink, makeLink } from "@/lib/client-api";
import { briefParts } from "@/lib/output";
import { readiness } from "@/lib/readiness";
import { toReview } from "@/lib/review";
import type { Brief, Deliverable, Line, Proposal, Version } from "@/lib/schema";
import { saveNow, useSaveState } from "@/lib/store";
import { newId } from "@/lib/assemble";
import { useProject } from "../project";
import { ContactChoice, ShareWhatsApp, useContact } from "../whatsapp";
import { AddButton, Confirm, CopyButton, Editable, Next, RemoveButton, Section, StatusMark } from "../ui";

const day = (s: string) => new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
export const agreedBy = (v: Version) => `Version ${v.n}, agreed by ${v.by} on ${day(v.answeredAt)}${v.how === "told" ? " (recorded by us)" : ""}`;

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** Exactly what the client sees: the frozen lines, the price, and what moved since they last agreed. */
function pageOf(b: Brief, v: Version) {
  const groups = Object.entries(GROUP_LABEL).flatMap(([g, title]) => {
    const lines = v.lines.filter((l) => l.group === g).slice(0, 200).map((l) => ({ label: cut(l.label, 700), text: cut(l.text, 1200) }));
    return lines.length ? [{ title, lines }] : [];
  });
  const last = baseline(b);
  return { title: cut(b.title.trim() || "Your project", 200), from: b.from.trim(), questions: [], assumptions: [], agree: { n: v.n, price: v.price, groups, changes: last ? diffLines(last.lines, v.lines).slice(0, 100).map((c) => cut(tellChange(c), 2000)) : [] } };
}

const Moves = ({ list }: { list: LineChange[] }) => <ul className="mt-1 list-disc space-y-1 pl-5 text-[0.9375rem]">{list.map((c) => <li key={(c.now ?? c.was)!.id} className="break-words">{tellChange(c)}</li>)}</ul>;

export function Agreement() {
  const { b, change, act } = useProject();
  const save = useSaveState();
  const contact = useContact(b.id);
  const v = latest(b), base = baseline(b);
  const [price, setPrice] = useState(v?.price ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const [told, setTold] = useState(false);
  const waiting = toReview(b).total, blocked = readiness(b).blockers.length;
  const moved = v?.state === "agreed" ? sinceAgreed(b) : [];
  const stale = v?.state === "draft" && diffLines(v.lines, snapshot(b)).length > 0;
  const doubts = doubtful(b);
  const n = v?.state === "draft" ? v.n : (v?.n ?? 0) + 1;

  /** The version is saved first, so the link always shows lines that are kept. */
  const send = async () => {
    if (contact.problem) return setError(contact.problem);
    setBusy(true); setError("");
    const next = saveVersion(b, price), fresh = latest(next)!;
    change((x) => ({ ...x, versions: next.versions }));
    try {
      if (!(await saveNow(b.id))) throw new ApiError("offline", "The project must be saved online first, and that did not work. Check your connection and try again.");
      const share = await makeLink(b.id, { ...pageOf(next, fresh), ...contact.page });
      change((x) => setVersion(x, fresh.id, { share }));
    } catch (e) { setError(e instanceof ApiError ? e.message : "The link could not be made. Please try again."); }
    setBusy(false);
  };
  const close = async () => {
    try { if (v?.share) await closeLink(b.id, v.share.id); act("Link closed", (x) => ({ ...x, versions: x.versions.filter((y) => y.state !== "draft") })); }
    catch (e) { setError(e instanceof ApiError ? e.message : "The link could not be closed. Please try again."); }
  };
  const record = (name: string) => {
    if (v?.share) void closeLink(b.id, v.share.id).catch(() => {});
    act("Agreement recorded", (x) => { const y = v?.state === "draft" && !stale ? x : saveVersion(x, price); return recordAnswer(y, latest(y)!.id, { ok: true, name, note: "", at: new Date().toISOString(), how: "told" }); });
    setTold(false);
  };
  const form = (
    <div className="mt-4 rounded-xl bg-canvas p-4">
      {waiting > 0 ? <p>First <a className="font-semibold underline underline-offset-2" href="#client/round">review {waiting === 1 ? "the point" : `the ${waiting} points`} from your client</a>. They are not in the brief yet.</p>
        : b.share ? <p>Your client still has a link with questions. <a className="font-semibold underline underline-offset-2" href="#client">Wait for the answers or close that link</a> first.</p>
          : doubts.length ? <Doubts list={doubts} />
          : <><div className="flex flex-wrap items-end gap-3"><label className="min-w-52 flex-1 font-semibold">Your price, as the client sees it<input value={price} maxLength={80} onChange={(e) => setPrice(e.target.value)} placeholder="Optional, for example ₹60,000" className="field mt-1 block font-normal" /></label>
            <button type="button" className="btn-mark px-6" disabled={busy || save === "browser"} onClick={() => void send()}><Link2 size={19} aria-hidden="true" />{busy ? "Making the link" : `Ask the client to agree to version ${n}`}</button></div>
            {save !== "browser" && <ContactChoice c={contact} />}
            {blocked > 0 && <p className="mt-3 text-[0.9375rem]"><b>{blocked === 1 ? "1 point still blocks" : `${blocked} points still block`} a price.</b> The client sees them as open.</p>}
            {save === "browser" && <p className="mt-3 text-[0.9375rem]">Links need the online database, and it is not set up here. You can still record what the client told you.</p>}
            <button type="button" className="btn-quiet mt-2 -ml-2" onClick={() => setTold(true)}>They already agreed by email or call</button></>}
    </div>);

  return (
    <div className="no-print mx-auto mb-6 max-w-3xl">
      <Section id="agree" title={v?.state === "agreed" ? `Version ${v.n} is agreed` : v?.state === "issue" ? `${v.by} wants something changed` : v?.share ? `Waiting for a yes to version ${v.n}` : "Agree on this brief"}
        intro={v?.state === "agreed" ? "Later wishes are compared with it, so extra work never slips in for free." : v?.state === "issue" || v?.share ? undefined : "Your client says yes to one fixed version. Every later wish is compared with it."}>
        {v?.state === "agreed" && <>
          <p data-testid="agreed" className="flex items-center gap-2.5"><StatusMark kind="confirmed" /><span><b>{agreedBy(v)}</b>{v.price && `, for ${v.price}`}</span></p>
          {moved.length > 0 ? <div className="mt-4 rounded-xl bg-ask-soft px-4 py-3"><p className="font-semibold">{moved.length === 1 ? "1 line is" : `${moved.length} lines are`} different now, and the client has not agreed to {moved.length === 1 ? "it" : "them"} yet.</p>
            <Moves list={moved.slice(0, 4)} />{moved.length > 4 && <details><summary className="min-h-9 content-center font-semibold">{moved.length - 4} more</summary><Moves list={moved.slice(4)} /></details>}</div>
            : <p className="mt-3"><Next href="#client/reply">The client wrote again? Compare it with version {v.n}</Next></p>}
          <ChangeNote />
          {moved.length > 0 && form}</>}
        {v?.state === "issue" && <><blockquote className="mt-1 break-words whitespace-pre-wrap"><span className="said">{v.note}</span></blockquote>
          <p className="mt-3 text-[0.9375rem] text-soft">Answer to version {v.n}, {day(v.answeredAt)}. Nothing in your brief has changed.</p><p className="mt-1"><Next href="#client/reply">Read it like a reply</Next></p>{form}</>}
        {v?.state === "draft" && v.share && <OpenAgreement b={b} v={v} stale={stale} onClose={() => setAsking(true)} onTold={() => setTold(true)} />}
        {(!v || (v.state === "draft" && !v.share)) && form}
        {base && v !== base && <p className="mt-3 text-[0.9375rem] text-soft">Until then, version {base.n} counts: {agreedBy(base).replace(/^Version \d+, /, "")}.</p>}
        {error && <p role="alert" className="mt-3 font-semibold text-stop">{error}</p>}
        {told && <Told onSave={record} onClose={() => setTold(false)} />}
        {asking && <Confirm title="Close this link?" text="Your client can no longer agree with it. You can make a new one after that." yes="Close the link" onYes={() => void close()} onClose={() => setAsking(false)} />}
      </Section>
    </div>
  );
}

/** A line like "Launch before 14 March" must not reach the client after the date has moved. */
function Doubts({ list }: { list: Deliverable[] }) {
  const { change } = useProject();
  const set = (id: string, p: Partial<Deliverable>) => change((x) => ({ ...x, deliverables: x.deliverables.map((d) => (d.id === id ? { ...d, ...p } : d)) }));
  return (
    <div data-testid="doubts"><p className="font-semibold">Check {list.length === 1 ? "this line" : `these ${list.length} lines`} first. A later answer may have changed {list.length === 1 ? "it" : "them"}.</p>
      <ul className="divide-y divide-line-2/60">{list.map((d) => <li key={d.id} className="py-3"><div className="flex flex-wrap items-center gap-2"><div className="min-w-0 flex-1 basis-60"><Editable className="font-semibold" label="Line to check" value={d.text} onChange={(text) => set(d.id, { text })} /></div>
        <button type="button" className="btn-line" aria-label={`This is right: ${d.text}`} onClick={() => set(d.id, { flag: "" })}>This is right</button></div><p className="mt-1 text-[0.9375rem] text-soft">{d.flag}</p></li>)}</ul></div>
  );
}

function OpenAgreement({ b, v, stale, onClose, onTold }: { b: Brief; v: Version; stale: boolean; onClose: () => void; onTold: () => void }) {
  const url = `${location.origin}/c/${v.share!.token}`;
  return (
    <div data-testid="open-agreement">
      <p>Send this link yourself. The client sees the brief{v.price ? `, ${v.price}` : ""} and two buttons: agree, or ask for a change. The answer appears here.</p>
      <div className="mt-3 flex flex-wrap gap-2"><ShareWhatsApp b={b} kind="agree" url={url} at={v.at} /><CopyButton className="btn-line" label="Copy link" what="agreement link" text={() => url} /><a href={url} target="_blank" rel="noreferrer" className="btn-line">Open as the client<ExternalLink size={17} aria-hidden="true" /></a><input readOnly value={url} aria-label="Agreement link" onFocus={(e) => e.target.select()} className="field min-h-11 w-full min-w-0 basis-full" /></div>
      {new Date(v.share!.expires) < new Date() && <p className="mt-3 font-semibold text-stop">This link has expired. Close it and make a new one.</p>}
      {stale && <p className="mt-3 rounded-xl bg-ask-soft px-4 py-3">You changed the brief after you made this link. The client still sees version {v.n} as it was.</p>}
      <div className="mt-2 flex flex-wrap gap-x-4"><button type="button" className="btn-quiet -ml-2" onClick={onClose}>Close the link</button><button type="button" className="btn-quiet" onClick={onTold}>They agreed by email or call</button></div>
    </div>
  );
}

function Told({ onSave, onClose }: { onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  return (
    <form className="mt-4 rounded-xl border border-line p-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave(name); }}>
      <label className="font-semibold">Who agreed?<input autoFocus required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="field mt-1 block font-normal" /></label>
      <p className="mt-2 text-[0.9375rem] text-soft">It is marked as recorded by you. Keep the email, because this is a note and not a signature.</p>
      <div className="mt-3 flex gap-2"><button type="submit" className="btn-main">Record the agreement</button><button type="button" className="btn-line" onClick={onClose}>Cancel</button></div></form>
  );
}

export function ChangeNote() {
  const { b } = useProject();
  const text = changeNote(b);
  if (!text) return null;
  return <details className="mt-4 rounded-xl border border-line px-4 py-2"><summary className="min-h-9 content-center font-semibold">Message about the changes since then</summary><p data-testid="change-note" className="mt-1 rounded-lg bg-canvas px-3.5 py-3 break-words whitespace-pre-wrap">{text}</p><div className="my-2 flex justify-end"><CopyButton className="btn-main" label="Copy message" what="message about the changes" text={() => text} /></div></details>;
}

/* ---------- Work the client did not mention ---------- */

const TERMS = { in: "In the price", out: "Not included", extra: "Extra work" } as const;
type Term = keyof typeof TERMS;
export function Terms() {
  const { b, change, act } = useProject();
  const [text, setText] = useState<string | null>(null);
  // What the client asked for by name is not up for a choice here. The user's own lines are.
  const list = b.deliverables.filter((d) => d.text.trim() && (d.basis === "suggested" || !!d.terms));
  const open = briefParts(b).undecided.length;
  const set = (id: string, terms: Term) => change((x) => ({ ...x, deliverables: x.deliverables.map((d) => (d.id === id ? { ...d, terms: d.terms === terms && d.basis === "suggested" ? "" : terms } : d)) }));
  const add = () => { if (text?.trim()) act("Added to “not included”", (x) => ({ ...x, deliverables: [...x.deliverables, { id: newId("del"), text: text.trim(), category: "build", priority: "medium", basis: "user", evidence: null, done: false, flag: "", terms: "out" }] })); setText(null); };
  return (
    <div className="no-print mx-auto mb-6 max-w-3xl"><Section id="terms" fold title="What your price covers" intro={open ? `${open} ${open === 1 ? "piece" : "pieces"} of work your client did not mention. Is ${open === 1 ? "it" : "each"} in the price?` : "What is in the price, what is not, and what costs extra."}>
      <ul className="divide-y divide-line">{list.map((d) => (
        <li key={d.id} data-testid="term" className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"><span className="min-w-0 flex-1 basis-60 break-words">{d.text}</span>
          <div role="group" aria-label={`Terms for ${d.text}`} className="flex rounded-ctl border border-line-2/70 bg-white p-0.5">{(Object.keys(TERMS) as Term[]).map((t) => <button key={t} type="button" aria-pressed={d.terms === t} onClick={() => set(d.id, t)} className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${d.terms === t ? "bg-ink text-white" : "text-soft hover:text-ink"}`}>{TERMS[t]}</button>)}</div>
          {d.basis === "user" && <RemoveButton what={d.text} onClick={() => act("Removed a line", (x) => ({ ...x, deliverables: x.deliverables.filter((y) => y.id !== d.id) }))} />}</li>))}</ul>
      {text === null ? <AddButton onClick={() => setText("")}>Add something that is not included</AddButton>
        : <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}><input autoFocus value={text} maxLength={300} onChange={(e) => setText(e.target.value)} aria-label="What is not included" placeholder="For example, product photography" className="field min-h-11 min-w-0 flex-1 basis-60" /><button type="submit" className="btn-main">Add</button></form>}
    </Section></div>
  );
}

/* ---------- A wish that comes after the agreement ---------- */

const SUGGEST: Record<Verdict, Choice | null> = { changes: null, excluded: "extra", extra: "extra", similar: "included", outside: "extra" };
export const Compared = ({ found, n }: { found: { verdict: Verdict; line: Line | null }; n: number }) => (
  <div data-testid="compared" className="rounded-lg bg-canvas px-3.5 py-2.5 text-[0.9375rem]"><p className="font-semibold">Compared with version {n}: {VERDICT[found.verdict].toLowerCase()}</p>
    {found.line && <p className="text-soft">{GROUP_LABEL[found.line.group]}: “{found.line.label && `${found.line.label}: `}{found.line.text}”</p>}</div>
);
export function LateChoice({ p, verdict }: { p: Proposal; verdict: Verdict }) {
  const { act } = useProject();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [price, setPrice] = useState(""), [time, setTime] = useState("");
  const done = (c: Choice) => act(CHOICE[c], (b) => decideRequest(b, p, c, price, time));
  return (
    <div className="w-full space-y-2"><div className="flex flex-wrap gap-2">{(["extra", "included", "later"] as const).map((c) => <button key={c} type="button" aria-expanded={c === "extra" ? choice === "extra" : undefined} className={c === SUGGEST[verdict] ? "btn-main" : "btn-line"} onClick={() => (c === "extra" ? setChoice("extra") : done(c))}>{CHOICE[c]}</button>)}</div>
      {choice === "extra" && <form className="flex flex-wrap items-end gap-2 rounded-xl border border-line p-3" onSubmit={(e) => { e.preventDefault(); done("extra"); }}>
        <label className="flex-1 basis-32 text-sm font-semibold">Extra price<input autoFocus value={price} maxLength={80} onChange={(e) => setPrice(e.target.value)} placeholder="₹5,000" className="field mt-1 block font-normal" /></label>
        <label className="flex-1 basis-32 text-sm font-semibold">Extra time<input value={time} maxLength={80} onChange={(e) => setTime(e.target.value)} placeholder="3 days" className="field mt-1 block font-normal" /></label>
        <button type="submit" className="btn-main">Save as extra work</button></form>}</div>
  );
}
