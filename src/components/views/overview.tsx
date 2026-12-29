"use client";
import { ArrowRight } from "lucide-react";
import { firstQuestions } from "@/lib/questions";
import { openAssumptions } from "@/lib/assumptions";
import { readiness, settledCount, type Reason } from "@/lib/readiness";
import type { Brief } from "@/lib/schema";
import { go, replyLabel, useProject, type View } from "../project";
import { Editable, Next, Section, StatusMark, type Mark } from "../ui";
import { Proof } from "./parts";

const TONE = { blocked: "bg-stop-soft", assumed: "bg-ask-soft", ready: "bg-good-soft" } as const;
const SIGN: Record<string, Mark> = { blocked: "conflict", assumed: "unclear", ready: "confirmed" };
const VIEW: Record<Reason["view"], View> = { requirements: "scope", checks: "checks", client: "client" };

/** The one thing to do now. Worked out from the state of the project, never by AI. */
function nextStep(b: Brief, answered: boolean): { title: string; text: string; button: string; view: View; target?: string } | null {
  const review = b.replies.at(-1)?.proposals.filter((p) => p.state === "open").length ?? 0;
  const ask = firstQuestions(b).length, assumed = openAssumptions(b).length;
  if (answered) return null;
  if (review) return { title: `Review ${review} ${review === 1 ? "point" : "points"} from your client`, text: "Nothing enters the brief until you accept it.", button: "Review the answers", view: "client", target: "round" };
  if (b.share) return { title: "Waiting for your client", text: "Send them the link if you have not done it yet. Their answers appear here.", button: "Open the link", view: "client" };
  if (b.replies.length && readiness(b).level !== "blocked") return { title: "You can write your offer now", text: ask ? `${ask} smaller ${ask === 1 ? "question is" : "questions are"} left. They are listed in the brief, and you can still ask them.` : "Read the brief once more, then print it or save it as a PDF.", button: "Open the brief", view: "brief" };
  if (ask || assumed) return { title: ask ? `Ask your client ${ask} ${ask === 1 ? "question" : "questions"}` : "Check your assumptions with the client", text: "They answer on a simple page, without an account. Then the same test runs again.", button: "Choose and send", view: "client" };
  return { title: "Your brief is ready to send", text: "Read it once more, then print it or save it as a PDF.", button: "Open the brief", view: "brief" };
}

export function OverviewView() {
  const { b, change, link } = useProject();
  const ready = readiness(b);
  const { settled, total } = settledCount(b);
  const step = nextStep(b, link.answered || link.busy);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold sm:text-4xl"><Editable label="Project title" value={b.title} placeholder="Name this project" onChange={(title) => change((x) => ({ ...x, title }))} /></h1>
      {b.engine === "basic" && <p className="rounded-xl bg-ask-soft px-4 py-3"><b>Made without AI.</b> The AI was not available, so our code only found clear words, and the situations are general ones. Start a new project later for a full reading.</p>}

      <section aria-label="Is it safe to price?" data-testid="verdict" data-level={ready.level} className={`grid gap-6 rounded-card p-5 sm:p-7 lg:grid-cols-[1.3fr_1fr] lg:items-center ${TONE[ready.level]}`}>
        <div className="flex gap-4"><StatusMark kind={SIGN[ready.level]} label="Result" size={36} /><div><h2 className="text-2xl font-extrabold sm:text-3xl">{ready.title}</h2><p className="mt-1.5 text-lg text-soft">{ready.detail}</p><p data-testid="settled" className="mt-2 text-soft">{settled} of {total} key decisions settled</p></div></div>
        {step && <div className="rounded-xl bg-white p-5"><h3 className="text-lg font-bold">{step.title}</h3><p className="mt-1 text-[0.9375rem] text-soft">{step.text}</p><button type="button" className="btn-main mt-4 w-full sm:w-auto" onClick={() => go(step.view, step.target)}>{step.button}<ArrowRight size={18} aria-hidden="true" /></button></div>}
      </section>

      <Matrix />
      <div className={`grid gap-6 lg:items-start ${ready.blockers.length ? "lg:grid-cols-2" : ""}`}>
        {ready.blockers.length > 0 && <Reasons id="blockers" title="What blocks a price" list={ready.blockers} mark="conflict" none="" />}
        <Reasons id="risks" title="What to write into your offer" list={ready.risks} mark="unclear" none="No open points." />
      </div>
      <Changes />
    </div>
  );
}

function Reasons({ id, title, list, mark, none }: { id: string; title: string; list: Reason[]; mark: Mark; none: string }) {
  const row = (r: Reason) => <li key={r.id}><a href={`#${VIEW[r.view]}/${r.id}`} className="group flex min-h-11 items-start gap-3 rounded-lg px-1 py-2.5 hover:bg-canvas"><StatusMark kind={mark} size={22} label="Open" /><span className="min-w-0 flex-1 break-words">{r.text}</span><ArrowRight size={17} className="mt-1 shrink-0 text-muted group-hover:text-ink" aria-hidden="true" /></a></li>;
  return (
    <Section id={id} title={title}>
      {list.length === 0 && <p className="text-soft">{none}</p>}
      <ul className="divide-y divide-line">{list.slice(0, 5).map(row)}</ul>
      {list.length > 5 && <details className="border-t border-line pt-2"><summary className="min-h-9 content-center font-semibold">{list.length - 5} more</summary><ul className="divide-y divide-line">{list.slice(5).map(row)}</ul></details>}
    </Section>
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
          <thead><tr className="text-sm text-muted"><th scope="col" className="py-2 pr-4 font-semibold">{b.checks.length - open} of {b.checks.length} settled</th>{cols.map((c) => <th key={c.id} scope="col" className="w-24 px-1 py-2 text-center align-bottom leading-tight font-semibold">{c.label}</th>)}</tr></thead>
          <tbody>{b.checks.map((c) => (
            <tr key={c.id} className="border-t border-line"><th scope="row" className="min-w-52 py-2.5 pr-4 font-normal"><a href={`#checks/${c.id}`} className="block rounded hover:underline"><b className="font-semibold">{c.scene}</b> <span className="text-soft">{c.question}</span></a></th>
              {cols.map((col) => { const s = col.of(c.id); return <td key={col.id} className="px-1 py-2.5 text-center"><span className="inline-grid">{s ? <StatusMark kind={s === "settled" ? "confirmed" : "unclear"} size={26} /> : <span className="text-sm text-muted" title="Not part of this run">–<span className="sr-only"> not part of this run</span></span>}</span></td>; })}</tr>))}</tbody>
        </table>
      </div>
    </Section>
  );
}

const KIND = { answer: "Answered", change: "Changed", new: "New request" } as const;
export function Changes() {
  const { b } = useProject();
  if (!b.history.length) return null;
  return (
    <Section id="changes" title="What changed, and why" intro="Only points you accepted.">
      <ol className="divide-y divide-line">{b.history.toReversed().map((h) => (
        <li key={h.id} data-testid="history" className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[8rem_1fr]"><p className="text-sm text-muted">{replyLabel(b, h.reply)}<br />{new Date(h.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>
          <div className="min-w-0"><p><b>{KIND[h.kind]}:</b> {h.kind === "new" ? h.after : h.label}</p>
            {h.before && <p className="text-soft">Before: <del>{h.before}</del></p>}
            {h.kind === "answer" && h.after !== h.evidence.quote && <p className="font-semibold">{h.after}</p>}<Proof e={h.evidence} />
            <Effects list={h.effects} /></div></li>))}</ol>
    </Section>
  );
}
export const Effects = ({ list }: { list: string[] }) => (list.length === 0 ? null : <div data-testid="effects" className="mt-2 rounded-lg bg-ask-soft px-3.5 py-2.5 text-[0.9375rem]"><p className="font-semibold">This also touches</p><ul className="list-disc pl-5">{list.map((e) => <li key={e}>{e}</li>)}</ul></div>);
