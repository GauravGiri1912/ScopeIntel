"use client";
/** What the AI really did in this project, and what our code stopped. Every number comes from a recorded step. */
import type { Step } from "@/lib/schema";
import { useProject } from "../project";
import { Next, Section } from "../ui";

const JOB: Record<Step["job"], [title: string, unit: string, stopped: string]> = {
  read: ["Read the first message", "points returned", "changed or refused by code"],
  imagine: ["Thought of everyday moments", "moments returned", "left out by code"],
  test: ["Looked for an answer to each moment", "moments judged", "not accepted by code"],
  reply: ["Read a reply", "quotes returned", "refused by code"],
  translate: ["Translated your questions into Hindi", "lines returned", "refused by code"],
};
const WHY: Record<string, string> = { rate_limited: "was busy", timeout: "took too long", unavailable: "could not be reached", invalid_output: "gave an unusable answer", not_configured: "is not set up" };

export function AiWork() {
  const { b } = useProject();
  if (b.engine !== "ai") return null;
  const stopped = b.steps.reduce((n, s) => n + s.stopped, 0);
  return (
    <Section id="ai-work" fold title="What the AI did, and what our code stopped" intro={b.steps.length ? `${b.steps.length} AI ${b.steps.length === 1 ? "step" : "steps"}. ${stopped ? `Our code changed or refused ${stopped} of the answers.` : "Every answer passed the checks in our code."}` : `Our code changed or refused ${b.caught.length} of the AI’s points.`}>
      {b.steps.length > 0 ? <ol className="divide-y divide-line">{b.steps.map((s, i) => { const [title, unit, stop] = JOB[s.job]; return (
        <li key={i} data-testid="ai-step" className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[1fr_auto]"><div className="min-w-0"><p className="font-semibold">{title}</p><p className="text-[0.9375rem] text-soft">{s.made} {unit}{s.stopped > 0 && <>, <b className="text-ink">{s.stopped} {stop}</b></>}</p>
          {s.tried.length > 0 && <p className="text-[0.9375rem] text-soft">{s.tried.map((t) => `${t.model} ${WHY[t.why] ?? "failed"}`).join(", ")}, so the next model took over.</p>}</div>
          <p className="text-sm text-muted sm:text-right">{s.model}<span className="sm:block"> {(s.ms / 1000).toFixed(1)} seconds</span></p></li>); })}</ol>
        : <p>Read by {b.model}. The single steps were not recorded for this project.</p>}
      {b.caught.length > 0 && <ul className="mt-3 space-y-2 rounded-xl bg-canvas px-4 py-3 text-[0.9375rem]">{b.caught.slice(0, 3).map((c, i) => <li key={i} className="break-words"><b className="font-semibold">AI said:</b> {c.claim} <span className="block text-soft">{c.result}</span></li>)}</ul>}
      {b.caught.length > 0 && <p className="mt-2"><Next href="#scope/log">Everything our code changed or left over</Next></p>}
    </Section>
  );
}
