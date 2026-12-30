"use client";
import { ClipboardCheck, FileText, FlaskConical, FolderOpen, LayoutDashboard, LoaderCircle, MessagesSquare, Undo2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { linkStatus, type LinkStatus } from "@/lib/client-api";
import { latest, recordAnswer } from "@/lib/agreed";
import { logOwn } from "@/lib/log";
import { firstQuestions } from "@/lib/questions";
import { readiness } from "@/lib/readiness";
import { toReview } from "@/lib/review";
import { linkRound } from "@/lib/rounds";
import type { Brief, Evidence } from "@/lib/schema";
import { updateProject, useProjects, useSaveState } from "@/lib/store";
import { SampleNote, Steps, Tip } from "./guide";
import { Header } from "./header";
import { go, ProjectContext, reveal, useHash, VIEWS, type Change, type View } from "./project";
import { Logo } from "./ui";
import { BriefView } from "./views/brief";
import { ChecksView } from "./views/checks";
import { ClientView } from "./views/client";
import { OverviewView } from "./views/overview";
import { ScopeView } from "./views/scope";

const NAV: Record<View, { label: string; icon: LucideIcon }> = {
  overview: { label: "Overview", icon: LayoutDashboard }, scope: { label: "Scope", icon: ClipboardCheck }, checks: { label: "Test", icon: FlaskConical },
  client: { label: "Client", icon: MessagesSquare }, brief: { label: "Brief", icon: FileText },
};
const SAVE = { loading: "Opening", saving: "Saving", saved: "Saved", offline: "Saved in this browser. Online copy will follow.", browser: "Saved in this browser only", signedout: "Signed out. Changes stay in this browser.", failed: "Not saved. Download your brief before you leave." } as const;

export function Workspace({ id }: { id: string }) {
  const projects = useProjects();
  const save = useSaveState();
  const b = projects?.find((d) => d.id === id);
  if (b) return <Editor b={b} />;
  if (projects === null || save === "loading") return <main id="main" className="grid min-h-dvh place-items-center"><p className="working text-soft">Opening the project</p></main>;
  return (
    <><Header /><main id="main" className="mx-auto max-w-lg px-4 py-20 text-center"><h1 className="text-3xl font-extrabold">This project is not here</h1>
      <p className="mt-3 text-soft">It was deleted, or it was made in another browser. A project opens only in the browser that made it.</p><Link href="/projects" className="btn-main mt-6">See your projects</Link></main></>
  );
}

function Editor({ b }: { b: Brief }) {
  const { view, target } = useHash();
  const save = useSaveState();
  const [focus, setFocus] = useState<Evidence | null>(null);
  const [undo, setUndo] = useState<{ what: string; before: Brief } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Undo restores a snapshot, so any later edit must cancel it.
  const change: Change = useCallback((f) => { setUndo(null); updateProject(b.id, (x) => logOwn(x, f(x))); }, [b.id]);
  const act = useCallback((what: string, f: (b: Brief) => Brief) => {
    setUndo({ what, before: b });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setUndo(null), 9000);
    updateProject(b.id, (x) => logOwn(x, f(x)));
  }, [b]);
  const show = useCallback((e: Evidence) => {
    setFocus(e);
    go("scope");
    setTimeout(() => document.getElementById("active-quote")?.scrollIntoView({ block: "center" }), 60);
  }, []);
  const link = useClientLink(b, change);
  useAgreementAnswer(b, change);

  useEffect(() => {
    if (!target) { scrollTo({ top: 0, behavior: "instant" }); return; }
    const t = setTimeout(() => { const el = reveal(target); el?.scrollIntoView({ block: "center" }); if (el?.tagName === "LI") el.classList.add("flash"); }, 60);
    return () => clearTimeout(t);
  }, [view, target]);
  useEffect(() => { document.title = `${b.title || "Project"} | ScopeIntel`; }, [b.title]);

  const ready = readiness(b);
  const review = toReview(b).total;
  const counts: Record<View, number> = {
    overview: 0, scope: b.contradictions.filter((c) => !c.resolution.trim()).length + b.requirements.filter((r) => r.status === "unclear").length, checks: b.checks.filter((c) => c.status === "open").length,
    client: link.answered ? 1 : review || (b.share ? 0 : firstQuestions(b).length), brief: 0,
  };
  const tone = { blocked: "bg-stop", assumed: "bg-peri", ready: "bg-mint" }[ready.level];

  return (
    <ProjectContext value={{ b, change, act, show, focus, link }}>
      <div className="lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] print:block">
        <aside className="no-print on-dark sticky top-0 z-30 bg-ink text-white lg:flex lg:h-dvh lg:flex-col">
          <div className="flex h-14 items-center justify-between gap-3 px-4 lg:h-auto lg:px-5 lg:pt-6"><Logo dark /><Link href="/projects" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-[0.9375rem] font-semibold hover:bg-white/10 lg:hidden"><FolderOpen size={18} aria-hidden="true" />Projects</Link></div>
          <div className="hidden px-5 pt-7 lg:block"><p className="line-clamp-3 font-display text-lg leading-snug font-bold">{b.title || "Untitled project"}</p><p className="mt-2 flex items-center gap-2 text-[0.9375rem] text-white/85"><span className={`size-2.5 rounded-full ${tone}`} aria-hidden="true" />{ready.title}</p></div>
          <nav aria-label="Project" className="fixed inset-x-0 bottom-0 z-30 border-t border-white/15 bg-ink lg:static lg:mt-6 lg:border-0 lg:px-3">
            <ul className="flex lg:block lg:space-y-1">{VIEWS.map((v) => {
              const { label, icon: Icon } = NAV[v];
              const on = v === view;
              return <li key={v} className="flex-1"><a href={`#${v}`} aria-current={on ? "page" : undefined} className={`relative flex min-h-15 flex-col items-center justify-center gap-0.5 text-xs font-semibold lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-ctl lg:px-3 lg:text-base ${on ? "text-marker lg:bg-white/12 lg:text-white" : "text-white/85 hover:bg-white/8"}`}>
                <Icon size={20} aria-hidden="true" className={on ? "text-marker" : ""} />{label}
                {counts[v] > 0 && <span className={`absolute top-1.5 left-1/2 ml-2 min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-bold tabular-nums lg:static lg:ml-auto lg:text-sm ${v === "client" && (link.answered || review) ? "bg-marker text-ink" : "bg-white/18 text-white"}`}><span className="sr-only">, </span>{counts[v]}<span className="sr-only"> open</span></span>}</a></li>;
            })}</ul>
          </nav>
          <div className="mt-auto hidden space-y-3 px-5 pb-6 text-sm lg:block"><Link href="/projects" className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-[0.9375rem] font-semibold hover:bg-white/10"><FolderOpen size={18} aria-hidden="true" />All projects</Link><p role="status" className="text-white/80">{SAVE[save]}</p></div>
        </aside>

        <main id="main" className="min-w-0 px-4 pt-6 pb-28 sm:px-8 lg:pt-9 lg:pb-16 print:p-0">
          <div className="mx-auto max-w-6xl">
            {save === "signedout" && <p role="alert" className="no-print mb-5 rounded-xl bg-stop-soft px-4 py-3"><b className="font-semibold">You are signed out.</b> Your changes stay in this browser and are saved online when you <Link href={`/login?next=/p/${b.id}`} className="font-semibold underline underline-offset-4">sign in again</Link>.</p>}
            {save === "failed" && <p role="alert" className="no-print mb-5 rounded-xl bg-stop-soft px-4 py-3 font-semibold">{SAVE.failed}</p>}
            {(link.answered || link.busy) && <div role="status" className="rise no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-card bg-marker px-5 py-4">
              <p className="font-display text-xl font-bold">{link.busy ? `Running the same ${b.checks.length} situations on the new answers` : "Your client answered"}</p>
              {link.busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <button type="button" className="btn-main" onClick={link.bring}>Read the answers and test again</button>}</div>}
            {link.error && <p role="alert" className="no-print mb-5 rounded-xl bg-stop-soft px-4 py-3">{link.error}</p>}
            <SampleNote /><Steps /><Tip key={view} view={view} />
            <div key={`view-${view}`} className="rise">{view === "overview" && <OverviewView />}{view === "scope" && <ScopeView />}{view === "checks" && <ChecksView />}{view === "client" && <ClientView />}{view === "brief" && <BriefView />}</div>
          </div>
        </main>
      </div>
      {undo && <div role="status" className="rise no-print fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-ink py-2 pr-2 pl-4 text-white shadow-xl ring-1 ring-white/20 lg:bottom-6"><span className="truncate">{undo.what}</span>
        <button type="button" className="btn text-marker hover:bg-white/10" onClick={() => { const { before } = undo; setUndo(null); updateProject(b.id, () => before); }}><Undo2 size={18} aria-hidden="true" />Undo</button></div>}
    </ProjectContext>
  );
}

/** Takes over the client's yes or no to a version as soon as it is there. It is their own answer, so nothing has to be read or reviewed. */
function useAgreementAnswer(b: Brief, change: Change) {
  const v = latest(b), project = b.id, version = v?.id, share = v?.state === "draft" ? v.share?.id : undefined;
  useEffect(() => {
    if (!share || !version) return;
    let on = true;
    const look = async () => {
      if (document.visibilityState !== "visible") return;
      const s = await linkStatus(project, share).catch(() => null), a = s?.answers;
      if (on && s?.status === "answered" && a?.agree) change((x) => recordAnswer(x, version, { ok: a.agree!.ok, name: a.agree!.name, note: a.extra, at: s.answeredAt ?? new Date().toISOString(), how: "link" }));
    };
    void look();
    const t = setInterval(look, 8000);
    document.addEventListener("visibilitychange", look);
    return () => { on = false; clearInterval(t); document.removeEventListener("visibilitychange", look); };
  }, [project, version, share, change]);
}

/** Looks for the client's answers while a link is open, and brings them in once, when the user asks. */
function useClientLink(b: Brief, change: Change) {
  const [status, setStatus] = useState<LinkStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { id, share } = b;
  const shareId = share?.id;
  useEffect(() => {
    if (!shareId) return;
    let on = true;
    const look = async () => { if (document.visibilityState === "visible") { const s = await linkStatus(id, shareId).catch(() => null); if (on && s) setStatus(s); } };
    void look();
    const t = setInterval(look, 8000);
    document.addEventListener("visibilitychange", look);
    return () => { on = false; clearInterval(t); document.removeEventListener("visibilitychange", look); };
  }, [id, shareId]);
  const mine = status?.id === shareId ? status : null;
  const bring = async () => {
    if (!mine?.answers || busy) return;
    setBusy(true); setError("");
    try {
      const round = await linkRound(b, mine.answers);
      change(round.apply);
      go("client", "round");
      if (!round.judged) setError("The AI was busy, so tapped answers were matched by code. The other situations were not tested again. You can run them from the Test page.");
      else if (!round.read) setError("The AI could not read the client’s extra note. It is shown below, so you can read it yourself.");
    } catch { setError("The answers could not be read right now. They are safe. Please try again."); }
    setBusy(false);
  };
  return { answered: mine?.status === "answered", expired: !!mine?.expired && mine.status === "waiting", busy, error, bring: () => void bring() };
}
