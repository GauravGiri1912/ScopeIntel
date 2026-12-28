"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { basicBrief } from "@/lib/basic";
import { BUILDERS, settledCount } from "@/lib/blindspots";
import { ApiError, requestBrief } from "@/lib/client-api";
import { SAMPLES } from "@/lib/samples";
import { AnalyzeRequestSchema, MAX_REQUEST_CHARS } from "@/lib/schema";
import { addDraft, removeDraft, useDrafts } from "@/lib/store";
import { BuilderFace } from "./builder-face";
import { Icon, RemoveButton, StatusMark } from "./ui";
import { takeReused } from "@/lib/reuse";

export function Home() {
  const router = useRouter();
  // Until the page's code has loaded, a click would reload the page and lose the text.
  const ready = useDrafts() !== null;
  const [text, setText] = useState(() => takeReused());
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<{ message: string; offerBasic: boolean } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);
  useEffect(() => () => abort.current?.abort(), []);

  const valid = () => {
    const r = AnalyzeRequestSchema.safeParse({ request: text });
    if (r.success) return true;
    setError({ message: r.error.issues[0].message, offerBasic: false });
    box.current?.focus();
    return false;
  };
  const open = (brief: ReturnType<typeof basicBrief>) => { addDraft(brief); router.push(`/draft/${brief.id}`); };

  async function run() {
    if (busy || !valid()) return;
    setError(null); setSeconds(0); setBusy(true);
    const c = (abort.current = new AbortController());
    try {
      open(await requestBrief(text, c.signal));
    } catch (e) {
      if (!c.signal.aborted) {
        const known = e instanceof ApiError;
        setError({ message: known ? e.message : "Something went wrong. Please try again.", offerBasic: !known || e.code !== "bad_request" });
      }
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <h1 className="font-display max-w-3xl text-[2.1rem] leading-[1.12] sm:text-[3.1rem]">Find what the client forgot to say</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">Paste one client message. You get an editable brief that confirms only what they really wrote, and one clear message to send back.</p>

      <form className="mt-7" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <div className="rounded-xl border-2 border-ink bg-white focus-within:shadow-[0_0_0_4px_var(--color-mari)]">
          <label htmlFor="request" className="block px-4 pt-3 font-bold sm:px-5">The client’s message</label>
          <textarea id="request" ref={box} value={text} disabled={busy || !ready} onChange={(e) => { setText(e.target.value); setError(null); }}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void run(); }}
            placeholder="Paste the email, chat or notes here, exactly as the client wrote them." aria-describedby="request-help" aria-invalid={!!error && !error.offerBasic}
            className="block h-56 w-full resize-y bg-transparent px-4 py-2 leading-relaxed outline-none placeholder:text-muted disabled:text-muted sm:h-60 sm:px-5" />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
            <p id="request-help" className={`text-sm ${text.length > MAX_REQUEST_CHARS ? "font-bold text-rasp" : "text-muted"}`}>{text.length.toLocaleString("en-IN")} of {MAX_REQUEST_CHARS.toLocaleString("en-IN")} characters. Best in English.</p>
            <button type="submit" disabled={busy || !ready} className="btn-main w-full px-6 sm:w-auto">{busy ? "Analysing" : "Analyse request"}{!busy && <Icon name="arrow" />}</button>
          </div>
        </div>
      </form>

      <div aria-live="polite">
        {busy && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl bg-mint-soft px-5 py-4">
            <div className="thinking flex -space-x-1">{BUILDERS.map((b) => <BuilderFace key={b.id} id={b.id} size={32} />)}</div>
            <div className="min-w-0 flex-1"><p className="font-bold">Reading the message and checking every quote</p><p className="text-sm text-ink-soft">This usually takes 10 to 40 seconds. <span aria-hidden="true" className="tabular-nums">{seconds}s so far.</span></p></div>
            <button type="button" className="btn-line" onClick={() => { abort.current?.abort(); setBusy(false); }}>Cancel</button>
          </div>
        )}
        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-rasp/40 bg-blush px-5 py-4">
            <p className="font-semibold">{error.message}</p>
            {error.offerBasic && <>
              <p className="mt-1 text-ink-soft">Your text is still here. Basic mode works without AI: it finds vague words, contradictions and missing decisions using fixed rules.</p>
              <div className="mt-3 flex flex-wrap gap-2"><button type="button" className="btn-main" onClick={() => void run()}>Try again</button><button type="button" className="btn-line" onClick={() => { if (valid()) open(basicBrief(text)); }}>Continue in Basic mode</button></div>
            </>}
          </div>
        )}
      </div>

      {!busy && <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-muted">Or try an example:</span>
        {SAMPLES.map((s) => <button key={s.id} type="button" disabled={!ready} onClick={() => { setText(s.text); setError(null); box.current?.focus(); }} className="min-h-10 rounded-lg border border-ink/20 bg-white px-3 pt-0.5 text-[0.9375rem] font-semibold hover:border-ink">{s.label}</button>)}
      </div>}
      <p className="mt-5 max-w-3xl text-sm text-muted">Remove names and private details first. We don’t store requests: drafts stay in this browser. The text goes to Google Gemini, or to Groq if Gemini is busy. Google may use it to improve its products, and people may review it.</p>

      <Drafts />
    </div>
  );
}

function Drafts() {
  const drafts = useDrafts();
  return (
    <section id="drafts" aria-labelledby="drafts-title" className="mt-14">
      <h2 id="drafts-title" className="text-xl font-bold">Your drafts</h2>
      {drafts === null ? <p className="mt-2 text-muted">Loading drafts</p> : drafts.length === 0 ? (
        <p className="mt-2 text-muted">No drafts yet. Each brief you make is saved here, in this browser only.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-white">
          {drafts.map((d) => {
            const { settled, total } = settledCount(d);
            return (
              <li key={d.id} className="flex items-center gap-2 py-1 pr-2 pl-4">
                <a href={`/draft/${d.id}`} className="group min-w-0 flex-1 py-2"><span className="block truncate font-semibold group-hover:underline">{d.title || "Untitled brief"}</span>
                  <span className="flex items-center gap-1.5 text-sm text-muted"><StatusMark kind={settled === total ? "confirmed" : "unclear"} size={15} />{settled} of {total} decisions settled, edited {new Date(d.updatedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></a>
                <RemoveButton what={`draft ${d.title}`} onClick={() => { if (window.confirm(`Delete “${d.title}”? This cannot be undone.`)) removeDraft(d.id); }} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
