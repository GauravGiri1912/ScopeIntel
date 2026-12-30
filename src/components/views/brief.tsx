"use client";
import { ArrowRight, Download, Printer } from "lucide-react";
import { openAssumptions } from "@/lib/assumptions";
import { DECISION } from "@/lib/decisions";
import { briefParts, briefText, offerConditions } from "@/lib/output";
import { openQuestions } from "@/lib/questions";
import { openPoints, readiness } from "@/lib/readiness";
import { toReview } from "@/lib/review";
import { recordedOn } from "@/lib/sample";
import type { Brief, Requirement } from "@/lib/schema";
import { replyLabel, useProject } from "../project";
import { diffLines, latest, requestLine, CHOICE, snapshot } from "@/lib/agreed";
import { CopyButton, Section } from "../ui";
import { agreedBy, Agreement, Terms } from "./agreed";
import { ViewTitle } from "./parts";

const day = (s: string) => new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
function download(b: Brief) {
  const url = URL.createObjectURL(new Blob([briefText(b)], { type: "text/markdown;charset=utf-8" }));
  Object.assign(document.createElement("a"), { href: url, download: `${b.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "brief"}.md` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The document people keep. Every line is taken from checked data, so no AI writes here. */
export function BriefView() {
  const { b } = useProject();
  const { included, background, excluded: notWanted, decided, behaves: agreed, vague, handover, undecided: offered, out, extra } = briefParts(b);
  const version = latest(b), signed = version?.state === "agreed" ? version : null;
  const same = signed && !diffLines(signed.lines, snapshot(b)).length;
  const waiting = toReview(b);
  const changed = b.history.filter((h) => h.kind !== "answer");
  const assumed = openAssumptions(b), questions = openQuestions(b);
  // The client may read this too, so it says what is open and not how we price it.
  const left = openPoints(b);
  return (
    <>
      <ViewTitle title="Brief" intro="Written from checked points only. Change it on the other pages and it follows.">
        <div className="flex flex-wrap gap-2"><button type="button" className="btn-main" onClick={() => window.print()}><Printer size={18} aria-hidden="true" />Print or save as PDF</button><button type="button" className="btn-line" onClick={() => download(b)}><Download size={18} aria-hidden="true" />Text file</button><CopyButton className="btn-line" what="complete brief" text={() => briefText(b)} /></div></ViewTitle>
      <Terms /><Offer /><Agreement />
      <article data-testid="paper" className="paper card mx-auto max-w-3xl space-y-9 px-5 py-8 shadow-(--shadow-lift) sm:px-12 sm:py-12">
        <header><p className="text-[0.9375rem] text-soft">Project brief, {day(b.updatedAt)}{b.from.trim() && `, prepared by ${b.from.trim()}`}</p>{signed && <p data-testid="signed" className="mt-1.5 font-semibold">{agreedBy(signed)}{!same && ". Changed since then, see below"}</p>}{b.sample && <p className="mt-1.5 font-semibold">Sample project. The AI results were recorded on {recordedOn(b)}, and our team wrote the client’s words.</p>}<h2 className="mt-1.5 text-3xl font-extrabold sm:text-4xl">{b.title || "Untitled project"}</h2>
          <p className="mt-4 border-l-4 border-ink pl-4"><b>{left ? `${left} ${left === 1 ? "point is" : "points are"} still to be confirmed.` : "Every point is settled."}</b>{b.replies.length > 0 && ` Includes ${b.replies.length} ${b.replies.length === 1 ? "reply" : "replies"} from the client.`}</p>
          {waiting.total > 0 && <div data-testid="unreviewed" className="mt-4 rounded-xl bg-stop-soft px-4 py-3"><p className="font-semibold">Not reviewed yet: {waiting.total} {waiting.total === 1 ? "point" : "points"} from the client {waiting.total === 1 ? "is" : "are"} not in this brief.</p>
            <ul className="mt-1 list-disc pl-5 text-[0.9375rem]">{waiting.cards.filter((p) => p.kind !== "answer").map((p) => <li key={p.id}>“{p.evidence.quote}”</li>)}</ul><a href="#client/round" className="no-print mt-1 inline-block font-semibold underline underline-offset-2">Review the answers</a></div>}
          <p className="mt-3 text-sm text-soft">“Included” and “decided” mean the client wrote it, unless marked “added by us”. This brief is a working document, not a contract.</p></header>

        <Part title="What is included">{included.length ? <ul className="space-y-2.5">{included.map((r) => <Item key={r.id} r={r}>{r.text}</Item>)}</ul> : <p>The client has not confirmed any feature yet.</p>}</Part>
        {background.length > 0 && <Part title="Limits and facts"><ul className="space-y-2.5">{background.map((r) => <Item key={r.id} r={r}>{r.text}</Item>)}</ul></Part>}
        {agreed.length > 0 && <Part title="How it behaves"><dl className="divide-y divide-line">{agreed.map((c) => <div key={c.id} className="grid gap-x-5 py-2.5 sm:grid-cols-[1fr_auto_1fr]"><dt>{c.scene} <span className="text-soft">{c.question}</span></dt><ArrowRight size={17} className="mt-1 hidden text-muted sm:block" aria-hidden="true" /><dd className="font-semibold">{c.answer === c.evidence?.quote ? `“${c.answer}”` : c.answer}{c.by === "user" && <Mine />}</dd></div>)}</dl></Part>}
        {(decided.length > 0 || vague.length > 0) && <Part title="What is decided"><dl className="divide-y divide-line">{decided.map((d) => <div key={d.id} className="grid gap-x-5 py-2.5 sm:grid-cols-[11rem_1fr]"><dt className="text-soft">{DECISION[d.id].label}</dt><dd className="font-semibold first-letter:uppercase">{d.answer}{d.origin !== "client" && <Mine />}</dd></div>)}
          {vague.map((a) => <div key={a.id} className="grid gap-x-5 py-2.5 sm:grid-cols-[11rem_1fr]"><dt className="text-soft">“{a.phrase}” means</dt><dd className="font-semibold">{a.answer}{!a.answeredBy && <Mine />}</dd></div>)}</dl></Part>}
        {handover.length > 0 && <Part title="What is handed over"><ul className="list-disc space-y-1.5 pl-5">{handover.map((d) => <li key={d.id}>{d.text}{d.done && " (done)"}{d.flag && <span className="text-soft"> To be rechecked: {d.flag}</span>}</li>)}</ul></Part>}
        {notWanted.length + out.length > 0 && <Part title="What is not included"><ul className="list-disc space-y-1.5 pl-5">{notWanted.map((r) => <li key={r.id}>{r.text}</li>)}{out.map((d) => <li key={d.id}>{d.text}<Mine /></li>)}</ul></Part>}
        {extra.length > 0 && <Part title="Extra work, priced separately"><ul className="list-disc space-y-1.5 pl-5">{extra.map((x) => <li key={x.id}>{x.text}</li>)}</ul></Part>}
        {offered.length > 0 && <Part title="Work the client did not mention"><p>Agree whether this is part of the price:</p><ul className="mt-2 list-disc space-y-1.5 pl-5">{offered.map((d) => <li key={d.id}>{d.text}{d.flag && <span className="text-soft"> To be rechecked: {d.flag}</span>}</li>)}</ul></Part>}
        {(assumed.length > 0 || questions.length > 0) && <Part title="Still to be confirmed">
          {assumed.length > 0 && <><p>Until the client says otherwise, this brief assumes:</p><ul className="mt-2 list-disc space-y-1.5 pl-5">{assumed.map((a) => <li key={a.decision}>{a.text}</li>)}</ul></>}
          {questions.length > 0 && <><p className={assumed.length ? "mt-4" : ""}>These points are open and can change the price or the date:</p><ul className="mt-2 list-disc space-y-1.5 pl-5">{questions.map((q) => <li key={q.id}>{q.text}</li>)}</ul></>}</Part>}
        {b.requests.length > 0 && <Part title="Asked for after the agreement"><ul className="space-y-2">{b.requests.map((r) => <li key={r.id}><b>{CHOICE[r.choice]}:</b> {requestLine(r)} <span className="text-soft">Compared with version {r.version}, {day(r.at)}.</span></li>)}</ul></Part>}
        {changed.length > 0 && <Part title="What changed since the first message"><ul className="space-y-2">{changed.map((h) => <li key={h.id}><b>{replyLabel(b, h.reply)}:</b> {h.kind === "new" ? `new request, ${h.after}` : <>{h.label.split(" · ")[0].replace(/\.$/, "")}. {h.before && <><del className="text-soft">{h.before}</del> </>}<b className="font-semibold">{h.after}</b></>}</li>)}</ul></Part>}
        <Part title="The client’s own words"><p className="text-sm font-semibold text-soft">First message, {day(b.createdAt)}</p><p className="mt-1 break-words whitespace-pre-wrap">{b.source}</p>{b.replies.map((r) => <div key={r.id} className="mt-4"><p className="text-sm font-semibold text-soft">{replyLabel(b, r.id)}, {day(r.at)}</p><p className="mt-1 break-words whitespace-pre-wrap">{r.text}</p></div>)}</Part>
      </article>
    </>
  );
}
/** Text for the offer itself. It is for the user, so it is not part of the printed brief. */
function Offer() {
  const { b } = useProject();
  const text = offerConditions(b);
  if (!text) return null;
  const n = readiness(b).blockers.length;
  return (
    <div className="no-print mx-auto mb-6 max-w-3xl"><Section id="offer" fold title="Conditions for your offer" intro="Paste them under your price, so an open point never becomes free work." action={<CopyButton className="btn-main" label="Copy conditions" what="conditions for your offer" text={() => text} />}>
      {n > 0 && <p className="mb-3 rounded-xl bg-stop-soft px-4 py-3">{n === 1 ? "1 point still blocks" : `${n} points still block`} a price. Conditions do not replace {n === 1 ? "that answer" : "those answers"}.</p>}
      <p data-testid="offer-text" className="rounded-xl bg-canvas px-4 py-3 break-words whitespace-pre-wrap">{text}</p></Section></div>
  );
}
const Part = ({ title, children }: { title: string; children: React.ReactNode }) => <section><h3 className="mb-3 border-b-2 border-ink pb-1.5 text-xl font-bold">{title}</h3>{children}</section>;
const Mine = () => <span className="ml-1.5 text-sm font-normal text-soft">(added by us)</span>;
/** A line the user reworded keeps the client's words beside it, but they no longer count as its proof. */
const Item = ({ r, children }: { r: Requirement; children: React.ReactNode }) => <li><span className="font-semibold">{children}</span>{r.origin === "user" && <Mine />}{r.origin === "edited" && <span className="ml-1.5 text-sm font-normal text-soft">(wording changed by us)</span>}{r.evidence && <span className="block text-[0.9375rem]">{r.origin === "edited" ? <span className="text-soft">The client wrote: “{r.evidence.quote}”</span> : <span className="said">{r.evidence.quote}</span>}</span>}</li>;
