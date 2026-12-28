"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, requestReply } from "@/lib/client-api";
import { replyName } from "@/lib/output";
import { applyProposal, basicReading, canSave, checkReply, replyPoints, replyRequest, targetLabel } from "@/lib/reply";
import type { Brief, Evidence, Proposal } from "@/lib/schema";
import { Icon, StatusMark } from "./ui";
import { Quote, Section } from "./workspace";

type Change = (f: (b: Brief) => Brief) => void;
type Do = (what: string, f: (b: Brief) => Brief) => void;
const accept = (id: string, settle = false) => (b: Brief) => {
  const p = b.replies.flatMap((r) => r.proposals).find((x) => x.id === id);
  return p && p.state === "open" ? applyProposal(b, settle ? { ...p, firm: true } : p).brief : b;
};
const setState = (id: string, state: Proposal["state"]) => (b: Brief): Brief => ({ ...b, replies: b.replies.map((r) => ({ ...r, proposals: r.proposals.map((p) => (p.id === id ? { ...p, state } : p)) })) });

export function ReplySection({ b, change, act, show }: { b: Brief; change: Change; act: Do; show: (e: Evidence) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; basic: boolean } | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const run = async (basic: boolean) => {
    if (text.trim().length < 2) return setError({ message: "Paste the client's reply first.", basic: false });
    setError(null);
    const points = replyPoints(b);
    try {
      let reading;
      if (basic) reading = basicReading(b, text, points);
      else {
        setBusy(true);
        abort.current = new AbortController();
        reading = await requestReply(replyRequest(b, text, points), abort.current.signal);
      }
      change((x) => ({ ...x, replies: [...x.replies, checkReply(x, text, reading, points, basic ? "basic" : "ai")] }));
      setText("");
    } catch (e) {
      if (!abort.current?.signal.aborted) setError({ message: e instanceof ApiError ? e.message : "Something went wrong. Please try again.", basic: true });
    } finally {
      setBusy(false);
    }
  };

  const latest = b.replies.at(-1);
  const open = latest?.proposals.filter((p) => p.state === "open") ?? [];
  const clear = open.filter((p) => p.firm && p.kind === "answer");

  return (
    <Section id="reply" title="Client replied?" intro="Paste the reply. You see what each sentence answers or changes, and nothing changes until you accept it." action={null}>
      <div className="rounded-lg border border-line bg-paper focus-within:border-ink">
        <textarea value={text} onChange={(e) => setText(e.target.value)} disabled={busy} rows={4} maxLength={20_000} aria-label="The client’s reply" placeholder="For example: 1. Priya approves everything. 2. UPI only. And the opening moved to 20 March." className="block w-full resize-y rounded-lg bg-transparent px-4 py-3 placeholder:text-muted focus:outline-none" />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2">
          <p className="text-sm text-muted">Sent to the same AI as the request. Remove private details first.</p>
          {busy
            ? <div className="flex items-center gap-3"><span role="status" className="font-semibold">Matching the reply to your open points</span><button type="button" className="btn-line" onClick={() => abort.current?.abort()}>Stop</button></div>
            : <button type="button" className="btn-main" onClick={() => run(false)}>Check the reply</button>}
        </div>
      </div>
      {error && <div role="alert" className="mt-3 rounded-lg bg-blush px-4 py-3"><p className="font-semibold">{error.message}</p>
        {error.basic && <><p className="text-[0.9375rem]">Your text is still here. You can match numbered answers such as “1. Priya” without AI, or type answers into the sections above.</p><button type="button" className="btn-line mt-2" onClick={() => run(true)}>Match numbered answers</button></>}</div>}

      {latest && (
        <div className="mt-5" data-testid="reply-result">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
            <h3 className="font-bold">{open.length ? `${open.length} ${open.length === 1 ? "point" : "points"} from ${replyName(b, latest.id)} to review` : latest.proposals.length ? `Everything in ${replyName(b, latest.id)} is reviewed` : `Nothing in ${replyName(b, latest.id)} could be matched`}{latest.engine === "basic" && <span className="ml-2 rounded bg-mari-soft px-2 pt-0.5 text-sm">No AI used</span>}</h3>
            {clear.length > 1 && <button type="button" className="btn-line" onClick={() => act(`Accepted ${clear.length} answers`, (x) => clear.reduce((y, p) => accept(p.id)(y), x))}><Icon name="check" />Accept all {clear.length} clear answers</button>}
          </div>
          {!latest.proposals.length && <p className="py-3 text-ink-soft">Type the answers into the sections above, or paste the reply again with a little more of its text.</p>}
          <ul className="divide-y divide-line">{latest.proposals.map((p) => <Card key={p.id} b={b} p={p} act={act} show={show} />)}</ul>
          {latest.unused.length > 0 && <details className="mt-2 text-[0.9375rem]"><summary className="font-semibold">{latest.unused.length === 1 ? "1 sentence was" : `${latest.unused.length} sentences were`} not matched to anything</summary><ul className="mt-2 space-y-1.5 rounded-lg bg-paper px-4 py-3">{latest.unused.map((u) => <li key={u.start}><Quote e={u} onShow={show} /></li>)}</ul></details>}
          {latest.caught.length > 0 && <details className="mt-2 text-[0.9375rem]"><summary className="font-semibold">Our code did not use {latest.caught.length} of the AI’s points</summary><ul className="mt-2 list-disc space-y-1 rounded-lg bg-paper py-3 pr-4 pl-8">{latest.caught.map((c) => <li key={c}>{c}</li>)}</ul></details>}
        </div>)}

      {b.history.length > 0 && (
        <div className="mt-6" id="changes"><h3 className="border-b border-line pb-2 font-bold">What changed since the first message</h3>
          <ol className="divide-y divide-line">{b.history.toReversed().map((h) => (
            <li key={h.id} data-testid="history" className="py-3"><p className="text-sm text-muted">{cap(replyName(b, h.reply))}, {h.at.slice(0, 10)}</p>
              <p><b>{KIND[h.kind]}:</b> {h.kind === "new" ? h.after : h.label}</p>
              {h.kind !== "new" && <p className="text-[0.9375rem]">{h.before && <><del className="text-muted">{h.before}</del> </>}<span className="font-semibold">{h.after}</span></p>}
              <Quote e={h.evidence} onShow={show} />
              <Effects list={h.effects} /></li>))}</ol></div>)}
    </Section>
  );
}

const KIND = { answer: "Answer", change: "Change", new: "New request" } as const;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const Effects = ({ list }: { list: string[] }) => list.length === 0 ? null : (
  <div className="mt-1.5 border-l-2 border-mari pl-3 text-[0.9375rem]" data-testid="effects"><p className="font-semibold">This also affects</p><ul>{list.map((e) => <li key={e}>{e}</li>)}</ul></div>
);

function Card({ b, p, act, show }: { b: Brief; p: Proposal; act: Do; show: (e: Evidence) => void }) {
  const preview = useMemo(() => (p.state === "open" ? applyProposal(b, p) : null), [b, p]);
  const labels = p.targets.map((t) => targetLabel(b, t)).filter(Boolean);
  const gone = p.kind !== "new" && !labels.length;
  if (p.state !== "open") return (
    <li data-testid="proposal" data-state={p.state} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-muted"><span className="min-w-0"><b>{p.state === "accepted" ? "Accepted" : "Skipped"}:</b> {p.evidence.quote}</span>
      {p.state === "skipped" && <button type="button" className="btn-quiet" onClick={() => act("Card reopened", setState(p.id, "open"))}>Look again</button>}</li>);
  const saved = preview?.brief.history.at(-1);
  return (
    <li data-testid="proposal" data-state="open" className="flex gap-3 py-4">{p.kind === "new" && p.firm ? <span className="grid size-[22px] shrink-0 place-items-center rounded-full border-2 border-ink bg-white"><Icon name="plus" size={14} /></span> : <StatusMark kind={!p.firm ? "unclear" : p.kind === "change" ? "conflict" : "confirmed"} label={!p.firm ? "Not settled" : KIND[p.kind]} />}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-muted">{p.kind === "new" ? "New request, not an answer to a question" : p.kind === "change" ? "Changes something already confirmed" : p.agrees ? "Agrees with our assumption" : p.firm ? "Answers" : "Mentions, but does not settle"}</p>
        {labels.map((l) => <p key={l} className="font-semibold">{l}</p>)}
        {(p.agrees || p.kind === "new") && <p className={p.kind === "new" ? "font-semibold" : ""}>{p.text}</p>}
        {p.kind === "change" && saved?.before && <p className="text-[0.9375rem]">Before: <del className="text-muted">{saved.before}</del></p>}
        <Quote e={p.evidence} onShow={show} />
        {p.note && <p className="text-[0.9375rem] text-ink-soft">{p.note}</p>}
        {gone && <p className="text-[0.9375rem] text-ink-soft">The line this was about is no longer in the brief.</p>}
        {!gone && canSave(p) && <Effects list={preview?.effects ?? []} />}
        <div className="mt-2 flex flex-wrap gap-2">
          {!gone && canSave(p) && <button type="button" className={p.firm ? "btn-main" : "btn-line"} onClick={() => act(p.firm ? "Accepted" : "Saved as Unclear", accept(p.id))}>{p.firm ? "Accept" : "Save as Unclear"}</button>}
          {!gone && !p.firm && p.kind === "answer" && <button type="button" className="btn-line" onClick={() => act("Accepted as the answer", accept(p.id, true))}>This does settle it</button>}
          <button type="button" className="btn-quiet" onClick={() => act("Skipped", setState(p.id, "skipped"))}>{canSave(p) && !gone ? "Skip" : "Keep asking"}</button>
        </div>
      </div>
    </li>
  );
}
