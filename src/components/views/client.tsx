"use client";
import { encode } from "uqr";
import { Check, ExternalLink, Languages, Link2, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { newId } from "@/lib/assemble";
import { ApiError, closeLink, makeLink, requestHindi } from "@/lib/client-api";
import { openAssumptions } from "@/lib/assumptions";
import { DECISION } from "@/lib/decisions";
import { linkText, messageOf, PRIORITY_LABEL } from "@/lib/output";
import { firstQuestions, MAX_PICKED, openQuestions } from "@/lib/questions";
import { baseline, compare, latest } from "@/lib/agreed";
import { parseChat, type Chat } from "@/lib/chat";
import { ChatPicker } from "../chat-picker";
import { ContactChoice, ShareWhatsApp, useContact } from "../whatsapp";
import { fitsHindi, hindiPage, linesToTranslate, type Lines } from "@/lib/hindi";
import { daysSince } from "@/lib/whatsapp";
import { applyProposal, canSave, targetLabel } from "@/lib/reply";
import { acceptCheck, refuseCheck, toReview } from "@/lib/review";
import { pastedRound } from "@/lib/rounds";
import { MAX_STEPS, type Brief, type Check as Situation, type Proposal, type Question, type Step } from "@/lib/schema";
import { runDiff } from "@/lib/situations";
import { saveNow, useSaveState } from "@/lib/store";
import { replyLabel, useProject } from "../project";
import { AddButton, Confirm, CopyButton, Editable, Notice, RemoveButton, Section, StatusMark, Switch } from "../ui";
import { ChangeNote, Compared, LateChoice } from "./agreed";
import { Changes, Effects } from "./overview";
import { OriginTag, Proof, ViewTitle } from "./parts";

export function ClientView() {
  const { b } = useProject();
  const reviewing = toReview(b).total > 0, agreeing = !!latest(b)?.share;
  return (
    <>
      <ViewTitle title="Client" intro="ScopeIntel never contacts your client. You choose what to ask, and you send it yourself." />
      <div className="space-y-6">
        <Round />
        {b.share ? <OpenLink /> : reviewing ? <p className="rounded-xl bg-ask-soft px-4 py-3">Review the points above first. The questions that are left appear here after that.</p> : agreeing ? <p className="rounded-xl bg-ask-soft px-4 py-3">Your client is looking at version {latest(b)!.n}. <a href="#brief/agree" className="font-semibold underline underline-offset-2">Close that link</a> if you want to ask more questions first.</p> : <Ask />}
        <PasteReply />
        <Changes />
      </div>
    </>
  );
}

/* ---------- What to ask ---------- */

/** What the client wrote about this point, so they recognise their own words. */
const contextOf = (b: Brief, q: Question) => {
  const e = q.related.kind === "decision" ? b.decisions.find((d) => d.id === q.related.id)?.evidence : q.related.kind === "ambiguity" ? b.ambiguities.find((a) => a.id === q.related.id)?.evidence : null;
  return e ? e.quote.slice(0, 400) : "";
};
const pageOf = (b: Brief) => {
  const questions = firstQuestions(b), assumed = openAssumptions(b);
  return {
    page: { title: (b.title.trim() || "Your project").slice(0, 200), from: b.from.trim(), questions: questions.map((q) => ({ id: q.id, text: q.text.trim().slice(0, 600), context: contextOf(b, q), options: q.options.slice(0, 5).map((o) => o.slice(0, 300)) })), assumptions: assumed.map((a) => ({ id: a.decision, text: a.text.trim().slice(0, 300) })) },
    items: [...questions.map((q) => ({ id: q.id, kind: "question" as const })), ...assumed.map((a) => ({ id: a.decision as string, kind: "assumption" as const }))],
    sent: linkText(questions, assumed.map((a) => a.text)),
  };
};

/** The client's own words among the options stay as they are. */
const quotedIn = (b: Brief) => b.questions.filter((q) => q.related.kind === "contradiction").map((q) => q.id);
/** Hindi for one page. When the AI cannot help, our own sentences are still in Hindi and the rest stays in English. */
async function inHindi(b: Brief, page: Asked, before: Lines) {
  const quoted = quotedIn(b), need = linesToTranslate(page, quoted).filter((l) => !before[l]);
  let ai = before, busy = false, step: Step | null = null;
  if (need.length) try {
    const r = await requestHindi(need);
    ai = { ...before, ...r.lines };
    if (r.call) step = { ...r.call, job: "translate", made: Object.keys(r.lines).length, stopped: Object.entries(r.lines).filter(([en, hi]) => !fitsHindi(en, hi)).length };
  } catch { busy = true; }
  return { hindi: { ...hindiPage(page, quoted, ai), busy }, step };
}
type Asked = ReturnType<typeof pageOf>["page"];
type Hindi = NonNullable<NonNullable<Brief["share"]>["hindi"]>;
/** Changes when a question or a guess changes, so an old translation is never used for new words. */
const wording = (p: Asked) => JSON.stringify([p.questions.map((q) => [q.text, q.options]), p.assumptions]);

function Ask() {
  const { b, change } = useProject();
  const save = useSaveState();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const picked = firstQuestions(b);
  const rest = openQuestions(b).filter((q) => !picked.includes(q));
  const assumed = b.assumptions.filter((a) => b.decisions.some((d) => d.id === a.decision && (d.status === "missing" || d.status === "unclear")));
  const nothing = !picked.length && !openAssumptions(b).length;
  const contact = useContact(b.id);
  const [hindi, setHindi] = useState(false);
  const [draft, setDraft] = useState<(Hindi & { of: string }) | null>(null);
  const checked = hindi && draft?.of === wording(pageOf(b).page) ? draft : null;
  /** The Hindi is shown to the user first. The link is made with the next press. */
  const translate = async () => {
    setBusy(true); setError("");
    const { page } = pageOf(b);
    const { hindi: h, step } = await inHindi(b, page, draft?.lines ?? {});
    setDraft({ ...h, of: wording(page) });
    if (step) change((x) => ({ ...x, steps: [...x.steps, step].slice(-MAX_STEPS) }));
    setBusy(false);
  };
  const make = async () => {
    if (contact.problem) return setError(contact.problem);
    setBusy(true); setError("");
    try {
      if (!(await saveNow(b.id))) throw new ApiError("offline", "The project must be saved online first, and that did not work. Check your connection and try again.");
      const { page, items, sent } = pageOf(b);
      // A line the user emptied stays in English.
      const more: Hindi | null = checked && { left: checked.left, busy: checked.busy, lines: Object.fromEntries(Object.entries(checked.lines).map(([en, hi]) => [en, hi.trim()]).filter(([, hi]) => hi)) };
      const link = await makeLink(b.id, { ...page, ...contact.page, ...(more ? { hi: more.lines } : {}) });
      change((x) => ({ ...x, sent, share: { ...link, at: new Date().toISOString(), sent, items, ...(more ? { hindi: more } : {}) } }));
    } catch (e) { setError(e instanceof ApiError ? e.message : "The link could not be made. Please try again."); }
    setBusy(false);
  };
  const newQuestion = () => change((x) => ({ ...x, questions: [...x.questions, { id: newId("q"), text: "", why: "", weight: 50, priority: "medium", related: { kind: "user", id: "", label: "" }, origin: "user", answer: "", options: [], ask: "always" }] }));
  const drafts = b.questions.filter((q) => q.origin === "user" && q.related.kind === "user" && !q.text.trim());
  return (
    <Section id="ask" title={b.replies.length ? "Ask what is still open" : "Choose what to ask"} intro="The most important ones are already picked. A short list gets answered, a long one does not.">
      {nothing && !rest.length && !drafts.length ? <p className="rounded-xl bg-good-soft px-4 py-3">Nothing is left to ask. Every question has an answer.</p> : null}
      <ol className="divide-y divide-line">{picked.map((q, i) => <QuestionRow key={q.id} q={q} n={i + 1} />)}{drafts.map((q) => <QuestionRow key={q.id} q={q} />)}</ol>
      <AddButton onClick={newQuestion}>Write your own question</AddButton>
      {rest.length > 0 && <details className="border-t border-line pt-1"><summary className="min-h-11 content-center font-semibold">{rest.length} more you could ask</summary>{picked.length >= MAX_PICKED && <p className="text-soft">You have {MAX_PICKED} questions already. Remove one to add another.</p>}<ol className="divide-y divide-line">{rest.map((q) => <QuestionRow key={q.id} q={q} full={picked.length >= MAX_PICKED} />)}</ol></details>}

      {assumed.length > 0 && <div className="mt-5"><h3 className="text-lg font-bold">Guesses to say out loud</h3><p className="text-[0.9375rem] text-soft">Most people working on projects assume these and never mention them. Your client confirms or corrects each one.</p>
        <ul className="mt-2 divide-y divide-line">{assumed.map((a) => <li key={a.decision} className="flex items-center gap-3 py-2"><div className={`min-w-0 flex-1 ${a.include ? "" : "text-muted line-through"}`}><Editable label={`Guess about ${DECISION[a.decision].label}`} value={a.text} onChange={(text) => change((x) => ({ ...x, assumptions: x.assumptions.map((y) => (y.decision === a.decision ? { ...y, text } : y)) }))} /></div>
          <Switch on={a.include} label={`Tell the client our guess about ${DECISION[a.decision].label}`} onChange={(include) => change((x) => ({ ...x, assumptions: x.assumptions.map((y) => (y.decision === a.decision ? { ...y, include } : y)) }))} /></li>)}</ul></div>}

      <div className="mt-6 rounded-xl bg-canvas p-4 sm:p-5">
        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end"><label className="font-semibold">Your name, as the client sees it<input value={b.from} maxLength={80} onChange={(e) => change((x) => ({ ...x, from: e.target.value }))} placeholder="Optional" autoComplete="name" className="field mt-1 block max-w-sm font-normal" /></label>
          <button type="button" className="btn-mark px-6" disabled={busy || nothing || save === "browser"} onClick={hindi && !checked ? translate : make}>{hindi && !checked ? <Languages size={19} aria-hidden="true" /> : <Link2 size={19} aria-hidden="true" />}{hindi && !checked ? (busy ? "Translating" : "Translate, then check it") : busy ? "Making the link" : "Make the client link"}</button></div>
        {save !== "browser" && <div className="mt-3"><Switch on={hindi} label="Let the client read and answer in Hindi" onChange={setHindi}>Let the client read and answer in Hindi</Switch>
          {hindi && <p className="mt-1 text-sm text-soft">An AI service translates your questions. Your client can switch languages and always sees the English too. You check the Hindi before the link is made.</p>}
          {checked && <HindiReview h={checked} disabled={busy} onChange={(en, hi) => setDraft({ ...checked, lines: { ...checked.lines, [en]: hi } })} />}</div>}
        {save !== "browser" && <ContactChoice c={contact} />}
        <p className="mt-3 text-[0.9375rem] text-soft">{save === "browser" ? "Links need the online database, and it is not set up here. Copy the message below instead." : "The page shows only these questions and guesses, and the project title. Anyone with the link can answer it, once. It stops working after 30 days."}</p>
        {error && <p role="alert" className="mt-3 font-semibold text-stop">{error}</p>}
      </div>
      <Message />
    </Section>
  );
}

function QuestionRow({ q, n, full }: { q: Question; n?: number; full?: boolean }) {
  const { change, act } = useProject();
  const set = (p: Partial<Question>) => change((x) => ({ ...x, questions: x.questions.map((y) => (y.id === q.id ? { ...y, ...p, origin: y.origin === "client" && p.text !== undefined ? "edited" : y.origin } : y)) }));
  const own = q.related.kind === "user";
  return (
    <li id={q.id} data-testid="question" data-asked={!!n} className="flex items-start gap-2.5 py-3.5"><span className="w-6 shrink-0 pt-0.5 font-display text-lg font-bold text-line-2 tabular-nums" aria-hidden="true">{n}</span>
      <div className="min-w-0 flex-1"><Editable className="font-semibold" label="Question" value={q.text} placeholder="What do you need to know?" onChange={(text) => set({ text })} />
        {q.options.length > 0 && <ul aria-label="Short answers the client can tap" className="mt-1.5 flex flex-wrap gap-1.5 text-sm">{q.options.map((o) => <li key={o} className="inline-flex items-center rounded-md bg-ask-soft pl-2 break-words"><span className="min-w-0">{o}</span><button type="button" aria-label={`Remove answer: ${o}`} className="px-2 py-1 text-ask hover:text-stop" onClick={() => set({ options: q.options.filter((x) => x !== o) })}>×</button></li>)}</ul>}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 text-sm text-soft">{q.why && <span>{q.why}</span>}{!own && <span className="sr-only">{PRIORITY_LABEL[q.priority]} priority</span>}<OriginTag o={q.origin} /></div></div>
      {own ? <RemoveButton what="question" onClick={() => act("Removed a question", (x) => ({ ...x, questions: x.questions.filter((y) => y.id !== q.id) }))} />
        : n ? <button type="button" className="btn-quiet" aria-label={`Leave out: ${q.text}`} onClick={() => set({ ask: "never" })}>Leave out</button>
          : <button type="button" className="btn-quiet" disabled={full} aria-label={`Ask: ${q.text}`} onClick={() => set({ ask: "always" })}><Plus size={17} aria-hidden="true" />Ask</button>}</li>
  );
}

function Message() {
  const { b, change, act } = useProject();
  return (
    <details className="mt-3" id="message"><summary className="min-h-11 content-center font-semibold">Or send it as a normal message</summary>
      <div className="rounded-xl border border-line p-4"><div data-testid="message"><Editable label="Message for the client" value={messageOf(b)} onChange={(message) => change((x) => ({ ...x, message }))} /></div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3"><p className="text-sm text-soft">{b.message === null ? "It follows your choices above until you edit it." : <>You edited it, so it no longer follows your choices. <button type="button" className="font-bold underline" onClick={() => act("Message rebuilt", (x) => ({ ...x, message: null }))}>Write it again</button></>}</p>
          <CopyButton className="btn-line" label="Copy message" what="message for the client" text={() => messageOf(b)} onCopied={(sent) => change((x) => ({ ...x, sent }))} /></div></div></details>
  );
}

/* ---------- A link that is waiting ---------- */

function OpenLink() {
  const { b, act, link } = useProject();
  const share = b.share!;
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const url = `${location.origin}/c/${share.token}`;
  const waited = daysSince(share.at);
  const close = async () => {
    try { await closeLink(b.id, share.id); act("Link closed", (x) => ({ ...x, share: null })); } catch (e) { setError(e instanceof ApiError ? e.message : "The link could not be closed. Please try again."); }
  };
  return (
    <section aria-labelledby="link-title" data-testid="open-link" className="rounded-card bg-ink p-5 text-white on-dark sm:p-7">
      <h2 id="link-title" className="text-2xl font-extrabold">{link.answered ? "Your client answered" : link.expired ? "This link has expired" : "Send this link to your client"}</h2>
      <p className="mt-1.5 text-white/85">{link.answered ? "Read the answers and run the same test again." : link.expired ? "Close it and make a new one." : `${share.items.length} ${share.items.length === 1 ? "point" : "points"} to answer. Works on a phone, without an account. This page looks for answers by itself.`}</p>
      {!link.answered && !link.expired && waited > 0 && <p data-testid="waited" className="mt-2 font-semibold">No answer for {waited} {waited === 1 ? "day" : "days"}. A reminder is ready under “Share via WhatsApp”.</p>}
      {asking && <Confirm title="Close this link?" text="Your client can no longer answer it. You can make a new one after that." yes="Close the link" onYes={() => void close()} onClose={() => setAsking(false)} />}
      {link.answered ? <button type="button" className="btn-mark mt-5" onClick={link.bring} disabled={link.busy}>{link.busy ? "Reading and testing" : "Read the answers and test again"}</button>
        : <div className="mt-5 flex flex-wrap items-start gap-x-6 gap-y-4"><div className="min-w-0 flex-1 basis-72"><div className="flex flex-wrap gap-2">{!link.expired && <ShareWhatsApp b={b} kind="questions" url={url} at={share.at} hindi={!!share.hindi} dark />}<CopyButton className="btn border border-white/40 hover:bg-white/10" label="Copy link" what="client link" text={() => url} /><a href={url} target="_blank" rel="noreferrer" className="btn border border-white/40 hover:bg-white/10">Answer as the client<ExternalLink size={17} aria-hidden="true" /></a><input readOnly value={url} aria-label="Client link" onFocus={(e) => e.target.select()} className="min-h-11 w-full min-w-0 basis-full rounded-ctl bg-white px-3.5 font-medium text-ink" /></div><p className="mt-3 text-sm text-white/80">Trying it yourself? You can look without sending. The first answers sent are the ones that count.</p></div>
          {!link.expired && <figure className="flex items-center gap-3 max-sm:hidden"><Qr text={url} /><figcaption className="w-24 text-sm text-white/85">Scan it to open the page on a phone</figcaption></figure>}</div>}
      {error && <p role="alert" className="mt-3 font-semibold text-marker">{error}</p>}
      {share.hindi && <p data-testid="hindi" className="mt-4 text-[0.9375rem]">Your client can read this page in Hindi. {inEnglish(share.hindi)}</p>}
      <details className="mt-4 text-[0.9375rem]"><summary className="min-h-9 content-center font-semibold">What the page asks</summary><p className="mt-1 whitespace-pre-wrap text-white/85">{share.sent}</p></details>
      {!link.answered && <button type="button" className="mt-2 min-h-11 font-semibold text-white/85 underline underline-offset-4 hover:text-white" onClick={() => setAsking(true)}>Close the link and change the questions</button>}
    </section>
  );
}

const inEnglish = ({ left, busy }: Hindi) => (left ? `${left} ${left === 1 ? "point stays" : "points stay"} in English. ${busy ? "The AI could not translate now." : "The Hindi did not pass the checks in our code."}` : "");
/** The AI can misspell a word, and code cannot see that. So a person reads every line before the client does. */
function HindiReview({ h, disabled, onChange }: { h: Hindi; disabled: boolean; onChange: (en: string, hi: string) => void }) {
  const all = Object.entries(h.lines);
  return (
    <div data-testid="hindi-review" className="mt-3 rounded-xl bg-white p-4"><h3 className="text-lg font-bold">Check the Hindi</h3>
      <p className="text-[0.9375rem] text-soft">Our code checked numbers, quotes and “not”. It cannot see a wrong word, so correct any line here. An empty line stays in English.</p>
      {h.left > 0 && <p role="status" className="mt-2 font-semibold">{inEnglish(h)}</p>}
      {all.length > 0 && <ul tabIndex={0} aria-label="Hindi lines" className="mt-2 max-h-96 divide-y divide-line overflow-y-auto pr-1">{all.map(([en, hi]) => <li key={en}><label className="grid gap-x-5 gap-y-1 py-2.5 sm:grid-cols-2 sm:items-center"><span className="text-[0.9375rem] text-soft">{en}</span><textarea lang="hi" rows={hi.length > 45 ? 2 : 1} maxLength={900} value={hi} disabled={disabled} onChange={(e) => onChange(en, e.target.value)} className="field block resize-none py-2" /></label></li>)}</ul>}
    </div>
  );
}

function Qr({ text }: { text: string }) {
  const { data, size } = useMemo(() => encode(text, { border: 2 }), [text]);
  const path = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return <svg role="img" aria-label="QR code of the client link" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="size-32 rounded-lg bg-white"><path d={path} fill="#2b1436" /></svg>;
}

/* ---------- A reply from email or chat ---------- */

function PasteReply() {
  const { b, change } = useProject();
  const v = latest(b), base = baseline(b);
  // What the client wrote on the agreement page is read here, like any other reply.
  const [text, setText] = useState(v?.state === "issue" && !b.replies.some((r) => r.text === v.note) ? v.note : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; basic: boolean } | null>(null);
  const [chat, setChat] = useState<Chat | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const run = async (basic: boolean) => {
    if (chat) return setError({ text: "Choose who your client is first.", basic: false });
    if (text.trim().length < 2) return setError({ text: "Paste the client’s reply first.", basic: false });
    setError(null); setBusy(true);
    const ctrl = (abort.current = new AbortController());
    try {
      const round = await pastedRound(b, text.trim(), basic, ctrl.signal);
      change(round.apply); setText("");
      setTimeout(() => document.getElementById("round")?.scrollIntoView({ block: "start" }), 80);
    } catch (e) { if (!ctrl.signal.aborted) setError({ text: e instanceof ApiError ? e.message : "Something went wrong. Please try again.", basic: true }); }
    setBusy(false);
  };
  return (
    <Section id="reply" title={base ? "Did they write again?" : "Did they reply by email or chat?"} intro={base ? `Paste the message. Every new wish is compared with version ${base.n}, which you both agreed on.` : "Paste the reply. Any language or order is fine."}>
      <textarea value={text} onChange={(e) => { setText(e.target.value); setChat(parseChat(e.target.value)); setError(null); }} disabled={busy} rows={4} maxLength={20_000} aria-label="The client’s reply" placeholder="1. Priya approves everything. 2. UPI only. And the opening moved to 20 March." className="field block resize-y" />
      {chat && <ChatPicker key={chat.people.map((p) => p.name + p.count).join()} chat={chat} known={b.chat?.clients} onUse={(t) => { setText(t); setChat(null); setError(null); }} onNot={() => { setChat(null); setError(null); }} />}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-soft">An AI service reads this text. Remove private details first.</p>
        {busy ? <div className="flex items-center gap-3"><span role="status" className="working font-semibold">Reading it and testing {b.checks.length} situations again</span><button type="button" className="btn-line" onClick={() => abort.current?.abort()}>Stop</button></div> : <button type="button" className="btn-main" onClick={() => run(false)}>Read the reply</button>}</div>
      {error && <div className="mt-3"><Notice role="alert"><p className="font-semibold">{error.text}</p>{error.basic && <><p className="mt-1 text-[0.9375rem]">Your text is still here. Without AI, our code can match numbered answers such as “1. Priya”.</p><button type="button" className="btn-line mt-2.5" onClick={() => run(true)}>Match numbered answers</button></>}</Notice></div>}
    </Section>
  );
}

/* ---------- What the last reply did ---------- */

const accept = (id: string, settle = false) => (b: Brief) => {
  const p = b.replies.flatMap((r) => r.proposals).find((x) => x.id === id);
  return p && p.state === "open" ? applyProposal(b, settle ? { ...p, firm: true } : p).brief : b;
};
const mark = (id: string, state: Proposal["state"]) => (b: Brief): Brief => ({ ...b, replies: b.replies.map((r) => ({ ...r, proposals: r.proposals.map((p) => (p.id === id ? { ...p, state } : p)) })) });

function Round() {
  const { b, act } = useProject();
  const last = b.replies.at(-1);
  if (!last) return null;
  const at = b.runs.findIndex((r) => r.trigger === last.id);
  const diff = at > 0 ? runDiff(b, at) : null;
  // Cards of an earlier reply stay here too until they are reviewed.
  const { cards, checks, total } = toReview(b);
  const done = last.proposals.filter((p) => p.state !== "open");
  const clear = cards.filter((p) => p.firm && p.kind === "answer"), easy = clear.length + checks.length;
  // What needs thought comes first: changes, then new requests, then half answers.
  const rank = (p: Proposal) => (p.kind === "change" ? 0 : p.kind === "new" ? 1 : 2);
  const think = cards.filter((p) => !clear.includes(p)).sort((x, y) => rank(x) - rank(y));
  const settled = b.runs[at]?.results.filter((r) => r.status === "settled").length ?? 0;
  return (
    <section id="round" aria-labelledby="round-title" data-testid="round" className="card overflow-hidden">
      <div className="bg-good-soft px-4 py-5 sm:px-6"><h2 id="round-title" className="text-2xl font-extrabold">{replyLabel(b, last.id)}{diff && b.runs[at].results.length > 0 && `: ${settled} of ${b.runs[at].results.length} situations settled`}</h2>
        {diff && (diff.settled.length + diff.reopened.length + diff.changed.length > 0 ? <div className="mt-3 grid gap-x-8 gap-y-3 md:grid-cols-2"><Moved title="Answered now" kind="confirmed" list={diff.settled} /><Moved title="Open again" kind="unclear" list={diff.reopened} /><Moved title="Different answer now" kind="confirmed" list={diff.changed} /></div> : <p className="mt-1 text-soft">No situation changed.</p>)}
        {last.hindi && <p data-testid="in-hindi" className="mt-2 text-[0.9375rem]">Your client read the questions in Hindi. Tapped answers are shown as the English option they stand for.</p>}</div>
      <div className="px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-bold">{total ? `${total} ${total === 1 ? "point" : "points"} for you to review` : last.proposals.length || b.checks.some((c) => c.evidence?.msg === last.id) ? "Everything is reviewed" : "Nothing could be matched to a point"}{last.engine === "basic" && !last.share && <span className="tag ml-2 bg-ask-soft">No AI used</span>}</h3></div>
        {!last.proposals.length && !b.checks.some((c) => c.evidence?.msg === last.id) && <p className="mt-1 text-soft">Paste the reply again with a little more of its text, or write the answers in yourself.</p>}
        {think.length > 0 && <ul className="divide-y divide-line">{think.map((p) => <Card key={p.id} p={p} />)}</ul>}
        {easy > 0 && <div className="mt-2 mb-3 rounded-xl bg-canvas px-4 py-3"><div className="flex flex-wrap items-center justify-between gap-3"><h4 className="font-semibold">{easy === 1 ? "1 clear answer" : `${easy} clear answers`}</h4>
          {easy > 1 && <button type="button" className="btn-main" onClick={() => act(`Accepted ${easy} answers`, (x) => checks.reduce((y, c) => acceptCheck(y, c.id), clear.reduce((y, p) => accept(p.id)(y), x)))}><Check size={18} aria-hidden="true" />Accept all {easy} clear answers</button>}</div>
          <ul className="mt-1 divide-y divide-line">{clear.map((p) => <Card key={p.id} p={p} small />)}{checks.map((c) => <CheckRow key={c.id} c={c} />)}</ul></div>}
        {done.length > 0 && <details open={!total && done.length < 4}><summary className="min-h-11 content-center font-semibold">{done.length} reviewed</summary><ul className="divide-y divide-line">{done.map((p) => <li key={p.id} data-testid="proposal" data-state={p.state} className="flex items-baseline justify-between gap-4 py-2 text-soft"><span className="min-w-0 break-words"><b>{p.state === "accepted" ? "Accepted" : "Skipped"}:</b> {p.evidence.quote}</span>{p.state === "skipped" && <button type="button" className="btn-quiet shrink-0" onClick={() => act("Card reopened", mark(p.id, "open"))}>Look again</button>}</li>)}</ul></details>}
        {!total && <ChangeNote />}
        {last.unused.length > 0 && <details><summary className="min-h-11 content-center font-semibold">{last.unused.length === 1 ? "1 sentence was" : `${last.unused.length} sentences were`} not matched to anything</summary><ul className="space-y-1.5 rounded-xl bg-canvas px-4 py-3">{last.unused.map((u) => <li key={u.start}><Proof e={u} /></li>)}</ul></details>}
        {last.caught.length > 0 && <details><summary className="min-h-11 content-center font-semibold">Our code did not use {last.caught.length} of the AI’s points</summary><ul className="list-disc space-y-1 rounded-xl bg-canvas py-3 pr-4 pl-8 text-[0.9375rem]">{last.caught.map((c) => <li key={c}>{c}</li>)}</ul></details>}
      </div>
    </section>
  );
}
const Moved = ({ title, kind, list }: { title: string; kind: "confirmed" | "unclear"; list: Situation[] }) => (list.length === 0 ? null
  : <div><h3 className="font-sans font-semibold tracking-normal">{title}</h3><ul className="mt-1.5 space-y-2">{list.map((c) => <li key={c.id} className="flex gap-2.5"><StatusMark kind={kind} size={22} pop /><a href={`#checks/${c.id}`} className="min-w-0 hover:underline">{c.scene} <b className="font-semibold">{c.status === "settled" ? c.answer : c.note}</b></a></li>)}</ul></div>);

/** A situation the client's words settled. It joins the brief only when the user agrees that they do. */
function CheckRow({ c }: { c: Situation }) {
  const { act } = useProject();
  return (
    <li data-testid="answered-situation" className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 sm:flex-nowrap"><div className="min-w-0 flex-1 basis-full sm:basis-0"><p className="text-[0.9375rem] text-soft">{c.scene} {c.question}</p>{c.answer !== c.evidence?.quote && <p>{c.answer}</p>}{c.evidence && <Proof e={c.evidence} />}{c.before && <p className="text-[0.9375rem] text-soft">Before: <del>{c.before}</del></p>}</div>
      <div className="flex shrink-0 gap-1 max-sm:-ml-2"><button type="button" className="btn-quiet min-h-11 px-3" aria-label={`Ask again: ${c.scene}`} onClick={() => act("It will be asked again", (x) => refuseCheck(x, c.id))}>Ask again</button><button type="button" className="btn-quiet min-h-11 px-3 text-ink" aria-label={`Accept the answer: ${c.scene}`} onClick={() => act("Accepted", (x) => acceptCheck(x, c.id))}>Accept</button></div></li>
  );
}

const TITLE = { new: "New request. You did not ask about this", change: "Changes something already settled", agree: "Agrees with your guess", answer: "Answers", maybe: "Mentions it, but does not settle it" };
function Card({ p, small }: { p: Proposal; small?: boolean }) {
  const { b, act } = useProject();
  const preview = useMemo(() => applyProposal(b, p), [b, p]);
  const labels = p.targets.map((t) => targetLabel(b, t)).filter(Boolean);
  const gone = p.kind !== "new" && !labels.length;
  const before = p.kind === "change" ? preview.brief.history.at(-1)?.before : "";
  const save = !gone && canSave(p);
  const late = p.firm && !gone ? compare(b, p) : null;
  if (small && save) return (
    <li data-testid="proposal" data-state="open" className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 sm:flex-nowrap"><div className="min-w-0 flex-1 basis-full sm:basis-0"><p className="text-[0.9375rem] text-soft">{p.agrees ? "Agrees with your guess" : labels.join(" ")}</p>{p.agrees && <p>{p.text}</p>}<Proof e={p.evidence} />{p.note && <p className="text-[0.9375rem] text-soft">{p.note}</p>}{preview.effects.length > 0 && <p data-testid="effects" className="text-[0.9375rem] text-soft">Also: {preview.effects.join(" ")}</p>}</div>
      <div className="flex shrink-0 gap-1 max-sm:-ml-2"><button type="button" className="btn-quiet min-h-11 px-3" onClick={() => act("Skipped", mark(p.id, "skipped"))}>Skip</button><button type="button" className="btn-quiet min-h-11 px-3 text-ink" onClick={() => act("Accepted", accept(p.id))}>Accept</button></div></li>
  );
  return (
    <li data-testid="proposal" data-state="open" className="flex flex-wrap gap-x-3 gap-y-2 py-4 lg:flex-nowrap"><StatusMark kind={!p.firm ? "unclear" : p.kind === "change" ? "conflict" : p.kind === "new" ? "missing" : "confirmed"} label={!p.firm ? "Not settled" : p.kind === "change" ? "Change" : p.kind === "new" ? "New" : "Answer"} />
      <div className="min-w-0 flex-1 basis-3/4 space-y-1.5 lg:basis-0"><p className="text-sm font-semibold text-soft">{TITLE[p.kind === "answer" ? (!p.firm ? "maybe" : p.agrees ? "agree" : "answer") : p.kind]}</p>
        {labels.filter((l) => l !== before).map((l) => <p key={l} className="font-semibold">{l}</p>)}{(p.agrees || p.kind === "new") && <p className={p.kind === "new" ? "font-semibold" : ""}>{p.text}</p>}
        {before && <p className="text-soft">Before: <del>{before}</del></p>}<Proof e={p.evidence} />
        {p.note && <p className="text-[0.9375rem] text-soft">{p.note}</p>}{gone && <p className="text-[0.9375rem] text-soft">The line this was about is no longer in the brief.</p>}
        {save && <Effects list={preview.effects} />}
        {late && <><Compared found={late} n={baseline(b)!.n} /><LateChoice p={p} verdict={late.verdict} /></>}
        </div>{!late && <div className="flex shrink-0 flex-wrap gap-2 max-lg:pl-9 lg:flex-row-reverse lg:self-start">{save && <button type="button" className={p.firm ? "btn-main" : "btn-line"} onClick={() => act(p.firm ? "Accepted" : "Saved as unclear", accept(p.id))}>{p.firm ? "Accept" : "Save as unclear"}</button>}
          {!gone && !p.firm && p.kind === "answer" && <button type="button" className="btn-line" onClick={() => act("Accepted as the answer", accept(p.id, true))}>This does settle it</button>}
          <button type="button" className="btn-quiet min-h-11 px-3" onClick={() => act("Skipped", mark(p.id, "skipped"))}>{save ? "Skip" : "Keep asking"}</button></div>}</li>
  );
}
