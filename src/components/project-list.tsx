"use client";
import { ArrowRight, CopyPlus, Download, Plus, Search, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { baseline, latest } from "@/lib/agreed";
import { backupText, readBackup } from "@/lib/backup";
import { linkStatus } from "@/lib/client-api";
import { openPoints, readiness } from "@/lib/readiness";
import { toReview } from "@/lib/review";
import type { Brief } from "@/lib/schema";
import { addProject, addProjects, copyOf, findProjects, removeProject, useAccount, useProjects, useSaveState } from "@/lib/store";
import { Header } from "./header";
import { Confirm, RemoveButton } from "./ui";

const LEVEL = { blocked: "bg-stop", assumed: "bg-ask", ready: "bg-good" } as const;
const day = (s: string) => new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function ProjectList() {
  const projects = useProjects();
  const save = useSaveState(), account = useAccount();
  const [answered, setAnswered] = useState<string[]>([]);
  const [words, setWords] = useState("");
  const found = projects ? findProjects(projects, words) : [];
  const waiting = projects?.filter((b) => b.share).map((b) => `${b.id}|${b.share!.id}`).join(",") ?? "";
  useEffect(() => {
    if (!waiting || save === "loading" || save === "browser") return;
    let on = true;
    void Promise.all(waiting.split(",").map(async (x) => { const [p, s] = x.split("|"); return (await linkStatus(p, s).catch(() => null))?.status === "answered" ? p : null; }))
      .then((r) => { if (on) setAnswered(r.filter((x): x is string => !!x)); });
    return () => { on = false; };
  }, [waiting, save]);

  return (
    <>
      <Header />
      <main id="main" className="mx-auto max-w-[84rem] px-4 py-9 sm:px-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-4xl font-extrabold">Projects</h1><p className="mt-1.5 text-soft">{save === "browser" ? "Saved in this browser only." : account ? "Saved in your account, on every device." : save === "signedout" ? <>You are signed out. New changes stay in this browser until you <Link href="/login" className="font-semibold text-ink underline underline-offset-4">sign in again</Link>.</> : account === null ? <>Saved for this browser. <Link href="/signup" className="font-semibold text-ink underline underline-offset-4">Create an account</Link> to open them on every device.</> : "\u00a0"}</p></div><Link href="/new" className="btn-main"><Plus size={18} aria-hidden="true" />New project</Link></div>
        {projects === null ? <ul className="mt-7 space-y-3" aria-label="Loading projects">{[0, 1, 2].map((i) => <li key={i} className="card working h-24" />)}</ul>
          : projects.length === 0 ? <div className="card mt-7 px-6 py-14 text-center"><h2 className="text-2xl font-bold">No projects yet</h2><p className="mx-auto mt-2 max-w-md text-soft">Start with any message from a client, even a single line. You can also open the sample project from there.</p><Link href="/new" className="btn-main mt-5">Test a client message</Link></div>
            : <>{projects.length > 1 && <div className="relative mt-7 max-w-md"><Search size={19} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" /><input type="search" value={words} onChange={(e) => setWords(e.target.value)} aria-label="Search projects" placeholder="Search titles and client messages" className="field min-h-11 pl-11" /></div>}
              <p role="status" className={words.trim() ? "mt-4 text-soft" : "sr-only"}>{words.trim() && (found.length ? `${found.length} of ${projects.length} projects` : `No project contains “${words.trim()}”.`)}</p>
              <ul className={`space-y-3 ${projects.length > 1 ? "mt-4" : "mt-7"}`}>{found.map((b) => <Row key={b.id} b={b} answered={answered.includes(b.id)} />)}</ul></>}
      {projects !== null && <Backup projects={projects} inAccount={!!account} />}
      </main>
    </>
  );
}

/** A file is the way to another browser without an account, and a second copy with one. */
function Backup({ projects, inAccount }: { projects: Brief[]; inAccount: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const save = () => {
    const url = URL.createObjectURL(new Blob([backupText(projects)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: `scopeintel-backup-${new Date().toISOString().slice(0, 10)}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const open = async (f?: File) => {
    if (!f) return;
    const r = f.size > 50_000_000 ? null : readBackup(await f.text(), projects);
    if (!r) return setSaid({ ok: false, text: "This is not a ScopeIntel backup file." });
    const n = addProjects(r.projects), left = r.projects.length - n;
    const parts = [n ? `${n} ${n === 1 ? "project is" : "projects are"} back.` : "Nothing new in this file.", r.known ? `${r.known} already here.` : "", left ? `${left} did not fit, because 60 projects is the limit.` : "", r.broken ? `${r.broken} could not be read.` : ""];
    setSaid({ ok: !left && !r.broken, text: parts.filter(Boolean).join(" ") });
  };
  return (
    <section aria-labelledby="backup-title" className="mt-10 border-t border-line pt-6"><h2 id="backup-title" className="text-xl font-bold">Keep a copy</h2><p className="mt-1 max-w-2xl text-[0.9375rem] text-soft">{inAccount ? "Your projects are in your account. A backup file is a second copy that you hold yourself." : "Your projects open only in this browser. If you clear its data or change computers, a backup file brings them back."} It holds your clients’ messages, so keep it safe.</p>
      <div className="mt-3 flex flex-wrap gap-2">{projects.length > 0 && <button type="button" className="btn-line" onClick={save}><Download size={18} aria-hidden="true" />Save a backup</button>}<button type="button" className="btn-line" onClick={() => file.current?.click()}><Upload size={18} aria-hidden="true" />Open a backup</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} /></div>
      {said && <p role={said.ok ? "status" : "alert"} className={`mt-3 rounded-xl px-4 py-3 ${said.ok ? "bg-good-soft" : "bg-stop-soft"}`}>{said.text}</p>}</section>
  );
}

function Row({ b, answered }: { b: Brief; answered: boolean }) {
  const [asking, setAsking] = useState(false);
  const r = readiness(b);
  const settled = b.checks.filter((c) => c.status === "settled").length;
  const review = toReview(b).total, v = latest(b);
  return (
    <li className="card relative flex items-center gap-4 py-4 pr-3 pl-4 transition-shadow focus-within:shadow-(--shadow-lift) hover:shadow-(--shadow-lift) sm:pl-6">
      <span className={`size-3 shrink-0 rounded-full ${LEVEL[r.level]}`} aria-hidden="true" />
      <div className="grid min-w-0 flex-1 gap-x-6 gap-y-1 md:grid-cols-[1.4fr_1fr_1fr] md:items-center">
        <div className="min-w-0"><Link href={`/p/${b.id}`} className="block truncate rounded font-display text-lg font-bold after:absolute after:inset-0">{b.title || "Untitled project"}</Link><p className="text-sm text-muted">{b.sample && <b className="font-semibold text-soft">Sample, recorded. </b>}Edited {day(b.updatedAt)}</p></div>
        <p><span className="font-semibold">{r.title}</span><span className="block text-sm text-muted">{r.blockers.length ? `${r.blockers.length} blocking` : `${openPoints(b)} open`}, {settled} of {b.checks.length} situations settled</span></p>
        <p>{answered ? <span className="tag bg-marker">Your client answered</span> : b.share ? <span className="tag bg-ask-soft text-ask">Waiting for your client</span> : review ? <span className="tag bg-marker">{review} to review</span> : v?.share ? <span className="tag bg-ask-soft text-ask">Waiting for a yes to version {v.n}</span> : v?.state === "issue" ? <span className="tag bg-marker">{v.by} wants a change</span> : baseline(b) ? <span className="tag bg-good-soft">Version {baseline(b)!.n} agreed</span> : <span className="text-sm text-muted">{b.replies.length ? `${b.replies.length} ${b.replies.length === 1 ? "round" : "rounds"} with the client` : "Not sent yet"}</span>}</p>
      </div>
      <div className="relative flex items-center"><button type="button" aria-label={`Duplicate project ${b.title}`} title="Duplicate" onClick={() => addProject(copyOf(b))} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"><CopyPlus size={17} aria-hidden="true" /></button><RemoveButton what={`project ${b.title}`} onClick={() => setAsking(true)} />{asking && <Confirm title={`Delete “${b.title || "Untitled project"}”?`} text="Its client link stops working too. This cannot be undone." yes="Delete the project" onYes={() => removeProject(b.id)} onClose={() => setAsking(false)} />}<ArrowRight size={18} className="text-muted" aria-hidden="true" /></div>
    </li>
  );
}
