"use client";
/** Help for a first visit: where you are in the four steps, one short tip for each page, and the sample label. */
import { Check, Lightbulb, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { readiness } from "@/lib/readiness";
import { recordedOn, sampleProject } from "@/lib/sample";
import type { Brief } from "@/lib/schema";
import { go, useProject, type View } from "./project";

/** Worked out from the project itself, so a step is only ticked when it has really happened. */
export function stepsOf(b: Brief): { label: string; view: View; done: boolean }[] {
  const asked = !!b.share || b.replies.length > 0;
  const reviewed = b.replies.length > 0 && !b.replies.some((r) => r.proposals.some((p) => p.state === "open"));
  return [
    { label: "Test the message", view: "overview", done: true },
    { label: "Ask your client", view: "client", done: asked },
    { label: "Review the answers", view: "client", done: reviewed },
    { label: "Ready to price", view: "brief", done: reviewed && readiness(b).level !== "blocked" },
  ];
}
export function Steps() {
  const { b } = useProject();
  const steps = stepsOf(b);
  const now = steps.findIndex((s) => !s.done);
  return (
    <nav aria-label="Steps" className="no-print mb-6">
      <ol className="flex gap-1.5 sm:gap-3">{steps.map((s, i) => (
        <li key={s.label} className="min-w-0 flex-1"><a href={`#${s.view}`} aria-current={i === now ? "step" : undefined} className="group block min-h-11 pt-1">
          <span aria-hidden="true" className={`block h-1.5 rounded-full transition-colors duration-500 ${s.done ? "bg-good" : i === now ? "bg-ink" : "bg-line"}`} />
          <span className={`mt-1.5 flex items-center gap-1.5 text-sm leading-tight font-semibold group-hover:underline ${s.done ? "text-good" : i === now ? "text-ink" : "text-muted"}`}>{s.done && <Check size={15} strokeWidth={3} className="shrink-0" aria-label="Done:" />}<span className={i === now ? "" : "max-sm:sr-only"}>{s.label}</span></span></a></li>))}</ol>
    </nav>
  );
}

const TIPS: Record<View, string> = {
  overview: "Start here. The coloured box says whether it is safe to give a price. The button in it is always the next step.",
  scope: "Yellow is always the client’s exact words. Click a yellow quote to see where they wrote it.",
  checks: "Each card is an ordinary day after launch that nobody has decided yet. Answer it yourself, or ask the client.",
  client: "Make one link and send it yourself. To see how it feels, open it and answer as the client.",
  brief: "This is what you keep. Open points stay visible, so you never promise something by accident.",
};
const KEY = "scopeintel:tips:v1";
const seen = (): string[] => { try { const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(x) ? x.map(String) : []; } catch { return []; } };
export function Tip({ view }: { view: View }) {
  const [hidden, setHidden] = useState(seen);
  if (hidden.includes(view)) return null;
  const hide = (list: string[]) => { setHidden(list); try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* it shows again next time */ } };
  return (
    <aside aria-label="Tip" className="rise no-print mb-6 flex items-start gap-3 rounded-xl border border-line bg-white py-2.5 pr-2 pl-4">
      <Lightbulb size={20} className="mt-1 shrink-0 text-ask" aria-hidden="true" /><p className="min-w-0 flex-1 py-0.5">{TIPS[view]} <button type="button" className="text-[0.9375rem] font-semibold text-soft underline underline-offset-2 hover:text-ink" onClick={() => hide(Object.keys(TIPS))}>Hide all tips</button></p>
      <button type="button" aria-label="Close this tip" title="Close this tip" className="grid size-9 shrink-0 place-items-center rounded-lg text-soft hover:bg-canvas hover:text-ink" onClick={() => hide([...hidden, view])}><X size={18} aria-hidden="true" /></button>
    </aside>
  );
}

/** Never leaves a doubt about what was recorded, what our team wrote, and what is live. */
export function SampleNote() {
  const { b, act } = useProject();
  const [busy, setBusy] = useState(false);
  if (!b.sample) return null;
  const { answered } = b.sample;
  const load = async (next: boolean) => {
    setBusy(true);
    const s = await sampleProject(next);
    act(next ? "Skipped to the client’s answers" : "Sample started again", (x) => ({ ...s, id: x.id }));
    setBusy(false);
    go(next ? "client" : "overview", next ? "round" : "");
  };
  return (
    <section aria-label="About this sample" data-testid="sample-note" className="no-print mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border-2 border-dashed border-line-2 px-4 py-3">
      <p className="min-w-0 flex-1 basis-80 text-[0.9375rem]"><b>Sample project, not live AI.</b> Our team wrote the client’s message{answered ? " and answers" : ""}. The AI results are from a real run on {recordedOn(b)}.<span className="max-sm:hidden"> Anything you send or test from here uses the live app.</span></p>
      <div className="flex flex-wrap gap-2">
        {!b.replies.length && !b.share ? <button type="button" className="btn-line" disabled={busy} onClick={() => void load(true)}>Skip to the client’s answers</button> : <button type="button" className="btn-line" disabled={busy} onClick={() => void load(false)}>Start the sample again</button>}
        <Link href="/" className="btn-quiet min-h-11 max-sm:hidden">Test your own message</Link></div>
    </section>
  );
}
