"use client";
import { ExternalLink, ArrowRight, Check, FileText, FolderOpen, LoaderCircle, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Progress } from "@/lib/ai/pipeline";
import { basicBrief } from "@/lib/basic";
import { ApiError, requestBrief } from "@/lib/client-api";
import { sampleProject } from "@/lib/sample";
import { CHAT_SAMPLE, SAMPLES } from "@/lib/samples";
import { parseChat, readTextFile, type Chat, type ChatUse } from "@/lib/chat";
import { AnalyzeRequestSchema, MAX_REQUEST_CHARS, type Brief } from "@/lib/schema";
import { addProject, useProjects } from "@/lib/store";
import { ChatNote, ChatPicker } from "./chat-picker";
import { WatchDemo } from "./demo";
import { Example } from "./example";
import { Logo, StatusMark } from "./ui";

export function Header({ projects }: { projects?: number }) {
  return (
    <header className="on-dark bg-ink text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo dark />
        <nav aria-label="Main" className="flex items-center gap-1 font-semibold">
          <Link href="/about" className="hidden min-h-11 items-center rounded-lg px-3 hover:bg-white/10 sm:inline-flex">How it works</Link>
          <Link href="/projects" className="inline-flex min-h-11 items-center rounded-lg px-3 hover:bg-white/10">Projects{!!projects && <span className="ml-2 rounded-full bg-white/15 px-2 text-sm tabular-nums">{projects}</span>}</Link>
        </nav>
      </div>
    </header>
  );
}

export function Landing() {
  const router = useRouter();
  const projects = useProjects();
  // Until the page's code has loaded, a click would reload the page and lose the text.
  const ready = projects !== null;
  const [text, setText] = useState("");
  /** A chat that still needs to know who the client is, and what was taken from it after that. */
  const [chat, setChat] = useState<Chat | null>(null);
  const [use, setUse] = useState<ChatUse | null>(null);
  const [help, setHelp] = useState(false);
  const write = (t: string) => { setChat(parseChat(t)); setUse(null); setText(t); setError(null); };
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [steps, setSteps] = useState<Progress[]>([]);
  const [error, setError] = useState<{ message: string; offerBasic: boolean } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const valid = () => {
    if (chat) { setError({ message: "Choose who your client is first.", offerBasic: false }); return false; }
    const r = AnalyzeRequestSchema.safeParse({ request: text });
    if (r.success) return true;
    setError({ message: r.error.issues[0].message, offerBasic: false });
    box.current?.focus();
    return false;
  };
  const openSample = async () => {
    const mine = projects?.find((b) => b.sample);
    if (mine) return router.push(`/p/${mine.id}`);
    setOpening(true);
    try { open(await sampleProject()); } catch { setOpening(false); setError({ message: "The sample could not be opened. Please try again.", offerBasic: false }); }
  };
  const open = (made: Brief) => { const b = use && !made.sample ? { ...made, chat: use } : made; addProject(b); router.push(`/p/${b.id}`); };
  async function run() {
    if (busy || !valid()) return;
    setError(null); setSteps([]); setBusy(true);
    scrollTo({ top: 0 });
    const c = (abort.current = new AbortController());
    try {
      open(await requestBrief(text, c.signal, (p) => setSteps((s) => [...s, p])));
    } catch (e) {
      if (!c.signal.aborted) {
        const known = e instanceof ApiError;
        setError({ message: known ? e.message : "Something went wrong. Please try again.", offerBasic: !known || e.code !== "bad_request" });
      }
      setBusy(false);
    }
  }
  async function pick(f: File | undefined) {
    if (!f) return;
    const t = await readTextFile(f);
    if (t === null) return setError({ message: "Choose a WhatsApp export (.zip or .txt) or a plain text file (.txt, .md, .eml or .csv) under 5 MB. For other documents, copy the text and paste it.", offerBasic: false });
    write(t);
    // A long chat is only shown after the client has been picked.
    if (parseChat(t)) setText(""); else setText(t.slice(0, MAX_REQUEST_CHARS + 1));
  }

  return (
    <>
      <Header projects={projects?.length} />
      <main id="main">
        <div className="on-dark bg-ink text-white">
          <div className="mx-auto max-w-6xl px-4 pt-8 pb-14 sm:px-6 sm:pt-14 sm:pb-20">
            {busy ? <Working steps={steps} text={text} onCancel={() => { abort.current?.abort(); setBusy(false); }} /> : (
              <div className="grid items-center gap-9 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
                <div>
                  <h1 className="text-[2.6rem] leading-[1.02] font-extrabold sm:text-6xl">Try the project before you build it</h1>
                  <p className="mt-5 max-w-lg text-lg text-white/85">For freelancers and small teams who must price a project from a short message. ScopeIntel finds what nobody has decided, gets the answers from your client, and writes a brief you can price.</p>
                  <div className="mt-7 flex flex-wrap items-center gap-3"><button type="button" disabled={!ready || opening} onClick={() => void openSample()} className="btn border border-white/50 hover:bg-white/10"><FolderOpen size={18} aria-hidden="true" />{opening ? "Opening" : "Open a sample project"}</button><WatchDemo /></div>
                  <p className="mt-2 text-sm text-white/80">The sample opens at once. It is a recorded real example, no typing needed.</p>
                </div>
                <div className="min-w-0">
                  <form onSubmit={(e) => { e.preventDefault(); void run(); }} className="rounded-2xl bg-white p-4 text-ink shadow-2xl sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor="request" className="font-semibold">Your client’s message</label>
                      <button type="button" disabled={!ready} aria-expanded={help} onClick={() => setHelp(!help)} className="btn-line min-h-10 px-3 text-[0.9375rem]"><MessagesSquare size={17} aria-hidden="true" />Paste or import a WhatsApp chat</button></div>
                    {help && !chat && !use && <div data-testid="chat-help" className="mt-2 rounded-xl bg-ask-soft px-4 py-3 text-[0.9375rem]">
                      <p className="font-semibold">WhatsApp does not let websites read your chats, so you bring the chat here.</p>
                      <ol className="mt-1.5 list-decimal space-y-0.5 pl-5"><li>On a computer, open the chat in WhatsApp Web.</li><li>Select the messages and copy them.</li><li>Paste them in the box below. Only your client’s words are used.</li></ol>
                      <div className="mt-2.5 flex flex-wrap gap-2"><a href="https://web.whatsapp.com" target="_blank" rel="noopener noreferrer" className="btn-main">Open WhatsApp Web<ExternalLink size={17} aria-hidden="true" /></a><button type="button" className="btn-line" onClick={() => write(CHAT_SAMPLE)}>Try an example chat</button></div>
                      <p className="mt-3 border-t border-line pt-3">On a phone, or for a long chat: in WhatsApp choose <b className="font-semibold">Export chat</b>, then <b className="font-semibold">Without media</b>.</p>
                      <button type="button" className="btn-quiet -ml-2 min-h-11" onClick={() => file.current?.click()}><FileText size={17} aria-hidden="true" />Choose exported file</button></div>}
                    <textarea id="request" ref={box} value={text} disabled={!ready} onChange={(e) => { if (use && e.target.value) { setText(e.target.value); setError(null); } else write(e.target.value); }}
                      onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void run(); }}
                      placeholder="Paste the email, WhatsApp chat or notes, exactly as the client wrote them" aria-describedby="request-help" aria-invalid={!!error && !error.offerBasic}
                      className="field mt-2 block h-44 resize-y leading-relaxed sm:h-52" />
                    {chat && <ChatPicker key={chat.people.map((p) => p.name + p.count).join()} chat={chat} onUse={(t, u) => { setText(t); setUse(u); setChat(null); setError(null); }} onNot={() => { setChat(null); if (!text) setText(chat.messages.map((m) => m.text).join("\n").slice(0, MAX_REQUEST_CHARS)); setError(null); }} />}
                    {use && <div className="mt-3 rounded-xl bg-good-soft px-4 py-3"><ChatNote use={use} /></div>}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button type="submit" disabled={!ready} className="btn-mark flex-1 px-6 sm:flex-none">Test this project<ArrowRight size={18} aria-hidden="true" /></button>
                      <button type="button" disabled={!ready} onClick={() => file.current?.click()} className="btn-quiet min-h-11"><FileText size={18} aria-hidden="true" />Open a file</button>
                      <input ref={file} type="file" accept=".txt,.md,.eml,.csv,.zip,text/plain,application/zip" aria-label="Chat or text file" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
                      <span id="request-help" className={`ml-auto text-sm tabular-nums ${text.length > MAX_REQUEST_CHARS ? "font-bold text-stop" : "text-muted"}`}>{text.length > 1000 && `${text.length.toLocaleString("en-IN")} of ${MAX_REQUEST_CHARS.toLocaleString("en-IN")}`}</span>
                    </div>
                    {error && (
                      <div role="alert" className="mt-3 rounded-xl bg-stop-soft px-4 py-3">
                        <p className="font-semibold">{error.message}</p>
                        {error.offerBasic && <>
                          <p className="mt-1 text-[0.9375rem]">Your text is still here. Basic mode needs no AI: fixed rules find vague words, contradictions and missing decisions, and add a few common situations.</p>
                          <div className="mt-3 flex flex-wrap gap-2"><button type="button" className="btn-main" onClick={() => void run()}>Try again</button><button type="button" className="btn-line" onClick={() => { if (valid()) open(basicBrief(text)); }}>Continue in Basic mode</button></div>
                        </>}
                      </div>
                    )}
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4"><span className="text-[0.9375rem] text-soft">No message at hand?</span>
                      {SAMPLES.map((s) => <button key={s.id} type="button" disabled={!ready} onClick={() => { write(s.text); box.current?.focus(); }} className="min-h-10 rounded-lg bg-canvas px-3 text-[0.9375rem] font-semibold hover:bg-line">{s.label}</button>)}</div>
                  </form>
                  <p className="mt-3 px-1 text-sm text-white/80">Remove names and private details first. The text goes to Google Gemini, or to Groq when Gemini is busy. Google may use it to improve its products. <Link href="/about#privacy" className="font-semibold underline underline-offset-2">More on privacy</Link></p>
                </div>
              </div>)}
          </div>
        </div>
        {!busy && <Example />}
      </main>
    </>
  );
}

/** Shows only steps that have really finished, and the situations as soon as the AI has written them. */
function Working({ steps, text, onCancel }: { steps: Progress[]; text: string; onCancel: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => { const t = setInterval(() => setSeconds((s) => s + 1), 1000); return () => clearInterval(t); }, []);
  const read = steps.find((s) => s.type === "read");
  const scenes = steps.find((s) => s.type === "imagined");
  const tested = steps.find((s) => s.type === "tested");
  const skipped = (step: string) => steps.some((s) => s.type === "skipped" && s.step === step);
  const rows: [string, string, boolean][] = [
    ["Reading what the client asked for", read ? `${read.asked} points found, ${read.confirmed} proved by the client’s words${read.conflicts ? `, ${read.conflicts} ${read.conflicts === 1 ? "contradiction" : "contradictions"}` : ""}` : "Every point needs an exact quote", !!read],
    ["Imagining the first month in use", scenes ? `${scenes.scenes.length} everyday moments chosen` : skipped("imagined") ? "The AI could not finish this, so common situations are used" : "Cancelling, running out, who does the work, who is allowed in", !!scenes || skipped("imagined")],
    ["Testing each moment against the message", tested ? `${tested.settled} answered, ${tested.open} open` : skipped("tested") ? "The AI could not finish this, so every moment stays open" : "No quote from the client, no pass", !!tested || skipped("tested")],
  ];
  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
      <div>
        <h1 className="text-4xl font-extrabold sm:text-5xl">Walking through your client’s project</h1>
        <p className="mt-3 text-white/85">Usually 15 to 30 seconds. <span className="tabular-nums" aria-hidden="true">{seconds}s so far.</span></p>
        <ol className="mt-8 space-y-5" aria-live="polite">{rows.map(([title, detail, done]) => (
          <li key={title} className="flex gap-3.5">
            <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${done ? "pop bg-mint text-ink" : "bg-white/15"}`}>{done ? <Check size={17} strokeWidth={3} aria-label="Done" /> : <LoaderCircle size={17} className="animate-spin" aria-label="Working" />}</span>
            <span><b className="block text-lg font-semibold">{title}</b><span className="text-white/80">{detail}</span></span>
          </li>))}</ol>
        <button type="button" onClick={onCancel} className="btn mt-8 border border-white/40 hover:bg-white/10">Cancel</button>
      </div>
      <div className="self-start rounded-2xl bg-white p-5 text-ink sm:p-6">
        {scenes ? <><p className="font-semibold">Imagine it is live</p><ul className="mt-3 divide-y divide-line">{scenes.scenes.map((s, i) => <li key={s} style={{ animationDelay: `${i * 130}ms` }} className="rise flex gap-3 py-3 font-display text-lg leading-snug font-semibold"><StatusMark kind="missing" label="Not tested yet" />{s}</li>)}</ul></>
          : <><p className="font-semibold">The message</p><p className="mt-2 line-clamp-[10] leading-relaxed whitespace-pre-wrap text-soft">{text}</p></>}
      </div>
    </div>
  );
}
