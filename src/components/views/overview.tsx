"use client";
import { ArrowRight } from "lucide-react";
import { baseline, CHOICE, latest, requestLine, sinceAgreed, VERDICT } from "@/lib/agreed";
import { firstQuestions } from "@/lib/questions";
import { openAssumptions } from "@/lib/assumptions";
import { beforeAfter } from "@/lib/output";
import { readiness, settledCount, type Reason } from "@/lib/readiness";
import { toReview } from "@/lib/review";
import type { Brief } from "@/lib/schema";
import { go, replyLabel, useProject, type View } from "../project";
import { Editable, Next, Section, StatusMark, type Mark } from "../ui";
import { AiWork } from "./ai-work";
import { Proof } from "./parts";

const TONE = { blocked: "bg-stop-soft", assumed: "bg-ask-soft", ready: "bg-good-soft" } as const;
const SIGN: Record<string, Mark> = { blocked: "conflict", assumed: "unclear", ready: "confirmed" };
const VIEW: Record<Reason["view"], View> = { requirements: "scope", checks: "checks", client: "client" };

/** The one thing to do now. Worked out from the state of the project, never by AI. */
function nextStep(b: Brief, answered: boolean): { title: string; text: string; button: string; view: View; target?: string } | null {
  const review = toReview(b).total;
  const ask = firstQuestions(b).length, assumed = openAssumptions(b).length;
  if (answered) return null;
  if (review) return { title: `Review ${review} ${review === 1 ? "point" : "points"} from your client`, text: "Nothing enters the brief until you accept it.", button: "Review the answers", view: "client", target: "round" };
  if (b.share) return { title: "Waiting for your client", text: "Send them the link if you have not done it yet. Their answers appear here.", button: "Open the link", view: "client" };
  const v = latest(b), base = baseline(b);
  if (v?.share) return { title: `Waiting for a yes to version ${v.n}`, text: "Send your client the link if you have not done it yet. The answer appears on the brief.", button: "Open the link", view: "brief", target: "agree" };
  if (v?.state === "issue") return { title: "Your client wants something changed", text: "Read the note, change the brief, and send a new version.", button: "Read the note", view: "brief", target: "agree" };
  if (base) return sinceAgreed(b).length ? { title: "Get a yes to what changed", text: `The brief is different from version ${base.n}, which your client agreed to.`, button: "See what changed", view: "brief", target: "agree" } : { title: `Version ${base.n} is agreed`, text: "If your client writes again, paste the message. New wishes are compared with what you agreed.", button: "Paste a new message", view: "client", target: "reply" };
  if (b.replies.length && readiness(b).level !== "blocked") return { title: "You can write your offer now", text: ask ? `${ask} smaller ${ask === 1 ? "question is" : "questions are"} left. They are listed in the brief, and you can still ask them.` : "Read the brief once more, then print it or save it as a PDF.", button: "Open the brief", view: "brief" };
  if (ask || assumed) return { title: ask ? `Ask your client ${ask} ${ask === 1 ? "question" : "questions"}` : "Check your assumptions with the client", text: "They answer on a simple page, without an account. Then the same test runs again.", button: "Choose and send", view: "client" };
  return { title: "Your brief is ready to send", text: "Read it once more, then print it or save it as a PDF.", button: "Open the brief", view: "brief" };
}

export function OverviewView() {
  const { b, change, link } = useProject();
  const ready = readiness(b);
  const { settled, total } = settledCount(b);
  const step = nextStep(b, link.answered || link.busy);
  // The open situations are listed in the table, so they are not repeated here.
  const other = ready.risks.filter((r) => !b.checks.some((c) => c.id === r.id));
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold sm:text-4xl"><Editable label="Project title" value={b.title} placeholder="Name this project" onChange={(title) => change((x) => ({ ...x, title }))} /></h1>
      {b.engine === "basic" && <p className="rounded-xl bg-ask-soft px-4 py-3"><b>Made without AI.</b> The AI was not available, so our code only found clear words, and the situations are general ones. Start a new project later for a full reading.</p>}

      <section aria-label="Is it safe to price?" data-testid="verdict" data-level={ready.level} className={`grid gap-6 rounded-card p-5 sm:p-7 lg:grid-cols-[1.3fr_1fr] lg:items-center ${TONE[ready.level]}`}>
        <div className="flex gap-4"><StatusMark kind={SIGN[ready.level]} label="Result" size={36} /><div><h2 className="text-2xl font-extrabold sm:text-3xl">{ready.title}</h2><p className="mt-1.5 text-lg text-soft">{ready.detail}</p><p data-testid="settled" className="mt-2 text-soft">{settled} of {total} key decisions settled</p></div></div>
        {step && <div className="rounded-xl bg-white p-5"><h3 className="text-lg font-bold">{step.title}</h3><p className="mt-1 text-[0.9375rem] text-soft">{step.text}</p><button type="button" className="btn-main mt-4 w-full sm:w-auto" onClick={() => go(step.view, step.target)}>{step.button}<ArrowRight size={18} aria-hidden="true" /></button></div>}
      </section>

      <AiWork />
      <BeforeAfter />
      <Matrix />
      <div className={`grid gap-6 lg:items-start ${ready.blockers.length && other.length ? "lg:grid-cols-2" : ""}`}>
        {ready.blockers.length > 0 && <Reasons id="blockers" title="What blocks a price" list={ready.blockers} mark="conflict" />}
        {other.length > 0 && <Reasons id="risks" title="Smaller points still open" list={other} mark="unclear" />}
      </div>
      {ready.level !== "blocked" && ready.risks.length > 0 && <p className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-xl border border-line bg-white px-4 py-3 sm:px-6"><span>The open points are ready as text for your offer.</span><Next href="#brief/offer">Conditions for your offer</Next></p>}
      <Changes />
    </div>
  );
}

function Reasons({ id, title, list, mark }: { id: string; title: string; list: Reason[]; mark: Mark }) {
  const row = (r: Reason) => <li key={r.id}><a href={`#${VIEW[r.view]}/${r.id}`} className="group flex min-h-11 items-start gap-3 rounded-lg px-1 py-2.5 hover:bg-canvas"><StatusMark kind={mark} size={22} label="Open" /><span className="min-w-0 flex-1 break-words">{r.text}</span><ArrowRight size={17} className="mt-1 shrink-0 text-muted group-hover:text-ink" aria-hidden="true" /></a></li>;
  return (
    <Section id={id} title={title}>
      <ul className="divide-y divide-line">{list.slice(0, 4).map(row)}</ul>
      {list.length > 4 && <details className="border-t border-line pt-2"><summary className="min-h-9 content-center font-semibold">{list.length - 4} more</summary><ul className="divide-y divide-line">{list.slice(4).map(row)}</ul></details>}
    </Section>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** What asking the client changed, counted from the test runs and from the points the user accepted. */
function BeforeAfter() {
  const { b } = useProject();
  const x = beforeAfter(b);
  if (!x) return null;
  const bar = (label: string, n: number, of: number, tone: string) => (
    <div><p className="font-semibold text-soft">{label}</p><p className="mt-0.5 font-display text-2xl font-extrabold tabular-nums sm:text-3xl">{n} of {of} <span className="font-sans text-base font-normal tracking-normal text-soft">situations settled</span></p>
      <div aria-hidden="true" className="mt-2.5 flex gap-1.5">{Array.from({ length: of }, (_, i) => <span key={i} className={`h-2.5 flex-1 rounded-full ${i < n ? tone : "bg-line"}`} />)}</div></div>);
  const got = [x.answers && plural(x.answers, "answer"), x.changes && plural(x.changes, "change"), x.requests && plural(x.requests, "new request")].filter(Boolean);
  return (
    <Section id="before-after" title="Before and after you asked"><div className="grid gap-x-10 gap-y-5 sm:grid-cols-2">{bar("With the first message only", x.before, x.total, "bg-line-2")}{bar("Now", x.now, x.totalNow, "bg-good")}</div>
      {got.length > 0 && <p className="mt-4 text-soft">You accepted {got.length > 1 ? `${got.slice(0, -1).join(", ")} and ${got.at(-1)}` : got[0]} from your client, each with their own words as proof.</p>}</Section>
  );
}

/** The same situations, run after every reply. Reading across a row shows when it was settled. */
function Matrix() {
  const { b } = useProject();
  if (!b.checks.length) return null;
  const all = b.runs.map((r) => ({ id: r.id, label: r.trigger === "first" ? "First message" : r.trigger === "edit" ? "Tested again" : replyLabel(b, r.trigger), of: (id: string) => r.results.find((x) => x.check === id)?.status }));
  const last = b.runs.at(-1);
  const moved = b.checks.some((c) => last?.results.find((r) => r.check === c.id)?.status !== c.status);
  if (moved) all.push({ id: "now", label: "After your review", of: (id) => b.checks.find((c) => c.id === id)?.status });
  const cols = all.length > 4 ? [all[0], ...all.slice(-3)] : all;
  const open = b.checks.filter((c) => c.status === "open").length;
  return (
    <Section id="matrix" title="Everyday situations" intro={b.checkSource === "ai" ? "Moments that will happen after launch. One passes only when the client’s own words settle it." : "General situations, chosen by our code because no AI was available."} action={<Next href="#checks">Open the test</Next>}>
      <div className="-mx-4 overflow-x-auto px-4 sm:-mx-6 sm:px-6" tabIndex={0} role="region" aria-label="Situations after each reply">
        <table className="w-full border-collapse text-left">
          <thead><tr className="text-sm text-muted"><th scope="col" className="py-2 pr-4 font-semibold">{b.checks.length - open} of {b.checks.length} settled</th>{cols.map((c) => <th key={c.id} scope="col" className="w-14 px-1 py-2 text-center align-bottom text-xs leading-tight font-semibold sm:w-24 sm:text-sm">{c.label}</th>)}</tr></thead>
          <tbody>{b.checks.map((c) => (
            <tr key={c.id} className="border-t border-line"><th scope="row" className="min-w-36 py-2.5 sm:min-w-52 pr-4 font-normal"><a href={`#checks/${c.id}`} className="block rounded hover:underline"><b className="font-semibold">{c.scene}</b> <span className="text-soft">{c.question}</span></a></th>
              {cols.map((col) => { const s = col.of(c.id); return <td key={col.id} className="px-1 py-2.5 text-center"><span className="inline-grid">{s ? <StatusMark kind={s === "settled" ? "confirmed" : "unclear"} size={26} /> : <span className="text-sm text-muted" title="Not part of this run">–<span className="sr-only"> not part of this run</span></span>}</span></td>; })}</tr>))}</tbody>
        </table>
      </div>
    </Section>
  );
}

const KIND = { answer: "Answered", change: "Changed", new: "New request" } as const;
export function Changes() {
  const { b } = useProject();
  if (!b.history.length && !b.log.length && !b.requests.length) return null;
  const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  // A late wish is told once, with what was decided about it.
  const told = (h: Brief["history"][number]) => h.kind === "new" && !h.effects.length && b.requests.some((r) => r.reply === h.reply && r.quote === h.evidence.quote);
  const all = b.history.filter((h) => !told(h)).toReversed(), big = all.filter((h) => h.kind !== "answer"), small = all.filter((h) => h.kind === "answer");
  const row = (h: Brief["history"][number]) => (
        <li key={h.id} data-testid="history" className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[8rem_1fr]"><p className="text-sm text-muted">{replyLabel(b, h.reply)}<span className="block">Accepted by you, {when(h.at)}</span></p>
          <div className="min-w-0"><p><b>{KIND[h.kind]}:</b> {h.kind === "new" ? h.after : h.label}</p>
            {h.before && <p className="text-soft">Before: <del>{h.before}</del></p>}
            {h.kind === "answer" && h.after !== h.evidence.quote && <p className="font-semibold">{h.after}</p>}<Proof e={h.evidence} />
            <Effects list={h.effects} /></div></li>);
  return (
    <Section id="changes" title="Decision history" intro="What your client decided, what you decided, and when.">
      {b.requests.length > 0 && <><h3 className="border-b border-line pb-2 font-bold">Asked for after the agreement</h3><ul className="mb-4 divide-y divide-line">{b.requests.toReversed().map((r) => <li key={r.id} data-testid="request" className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[8rem_1fr]"><p className="text-sm text-muted">Version {r.version}<span className="block">{when(r.at)}</span></p><div className="min-w-0"><p><b>{CHOICE[r.choice]}:</b> {requestLine(r)}</p>{r.quote && <p><span className="said">{r.quote}</span></p>}<p className="text-[0.9375rem] text-soft">{VERDICT[r.verdict]}{r.line && `: “${r.line}”`}</p></div></li>)}</ul></>}
      {big.length > 0 && <ol className="divide-y divide-line">{big.map(row)}</ol>}
      {small.length > 0 && <details open={!big.length && small.length < 4} className={big.length ? "border-t border-line pt-2" : ""}><summary className="min-h-11 content-center font-semibold">{small.length} {small.length === 1 ? "answer" : "answers"} accepted</summary><ol className="divide-y divide-line">{small.map(row)}</ol></details>}
      {b.log.length > 0 && <details className="border-t border-line pt-2"><summary className="min-h-11 content-center font-semibold">{plural(b.log.length, "change")} you made yourself</summary><ol className="divide-y divide-line">{b.log.toReversed().map((x) => <li key={x.id} data-testid="own-change" className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[8rem_1fr]"><p className="text-sm text-muted">{when(x.at)}</p><div className="min-w-0 break-words"><p className="font-semibold">{x.what}</p>{x.before && <p className="text-soft">Before: <del>{x.before}</del></p>}{x.after && <p>{x.after}</p>}</div></li>)}</ol></details>}
    </Section>
  );
}
export const Effects = ({ list }: { list: string[] }) => (list.length === 0 ? null : <div data-testid="effects" className="mt-2 rounded-lg bg-ask-soft px-3.5 py-2.5 text-[0.9375rem]"><p className="font-semibold">This also touches</p><ul className="list-disc pl-5">{list.map((e) => <li key={e}>{e}</li>)}</ul></div>);
