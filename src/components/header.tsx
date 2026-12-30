"use client";
import { ChevronDown, FolderOpen, LogOut, Settings2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { closeAccount } from "@/lib/client-api";
import { settle, signedOut, useAccount, useProjects, useSaveState, type Account } from "@/lib/store";
import { Confirm, Logo } from "./ui";

export function Header() {
  const projects = useProjects(), account = useAccount(), save = useSaveState();
  return (
    <header className="on-dark relative z-20 bg-ink text-white">
      <div className="mx-auto flex h-18 max-w-[84rem] items-center justify-between gap-3 px-4 sm:px-8">
        <Logo dark />
        <nav aria-label="Main" className="flex items-center gap-0.5 font-semibold sm:gap-1">
          <Link href="/about" className="hidden min-h-11 items-center rounded-lg px-3 hover:bg-white/10 md:inline-flex">How it works</Link>
          <Link href="/projects" className="inline-flex min-h-11 items-center rounded-lg px-2.5 hover:bg-white/10 sm:px-3">Projects{!!projects?.length && <span className="ml-2 rounded-full bg-white/15 px-2 text-sm tabular-nums">{projects.length}</span>}</Link>
          {account ? <Menu account={account} /> : account === null && save !== "browser" ? <>
            <Link href="/login" className="inline-flex min-h-11 items-center rounded-lg px-2.5 hover:bg-white/10 sm:px-3">Sign in</Link>
            <Link href="/signup" className="btn ml-1 border border-white/45 hover:bg-white/10 max-sm:hidden">Create account</Link></> : <span className="w-20" aria-hidden="true" />}
        </nav>
      </div>
    </header>
  );
}

/** Signs out only after everything is saved, or after the person has been told that something is not. */
export function useSignOut() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "unsaved" | "failed">("idle");
  const leave = async (force = false) => {
    setState("busy");
    if (!(await settle()) && !force) return setState("unsaved");
    try { await closeAccount(); } catch { return setState("failed"); }
    signedOut();
    setState("idle");
    router.push("/");
  };
  const ask = state === "unsaved" ? <Confirm title="Sign out without saving?" text="Some changes are only in this browser. Signing out removes them." no="Stay signed in" yes="Sign out anyway" onYes={() => void leave(true)} onClose={() => setState((s) => (s === "unsaved" ? "idle" : s))} />
    : state === "failed" ? <p role="alert" className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md rounded-xl bg-stop px-4 py-3 text-white shadow-xl">You are still signed in, because the server could not be reached. Please try again.</p> : null;
  return { busy: state === "busy", leave: () => void leave(), ask };
}

function Menu({ account }: { account: Account }) {
  const box = useRef<HTMLDetailsElement>(null);
  const { busy, leave, ask } = useSignOut();
  useEffect(() => {
    const close = (e: Event) => {
      const d = box.current;
      if (!d?.open || (e instanceof KeyboardEvent ? e.key !== "Escape" : d.contains(e.target as Node))) return;
      d.open = false;
      if (e instanceof KeyboardEvent) d.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, []);
  const item = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left font-semibold hover:bg-canvas";
  return (
    <><details ref={box} className="group relative ml-1">
      <summary aria-label={`Your account, ${account.name}`} className="flex min-h-11 list-none items-center gap-2 rounded-lg pr-1.5 pl-1 hover:bg-white/10 [&::-webkit-details-marker]:hidden"><span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-peri font-display font-bold text-ink">{[...account.name][0].toUpperCase()}</span><ChevronDown size={18} aria-hidden="true" className="transition-transform group-open:rotate-180" /></summary>
      <div className="light absolute right-0 mt-2 w-64 rounded-card bg-white p-2 text-ink shadow-2xl ring-1 ring-line"><p className="border-b border-line px-3 pt-1.5 pb-3"><b className="block truncate font-semibold">{account.name}</b><span className="block truncate text-sm text-muted">{account.email}</span></p>
        <div className="pt-2"><Link href="/projects" className={item}><FolderOpen size={18} aria-hidden="true" />Projects</Link><Link href="/account" className={item}><Settings2 size={18} aria-hidden="true" />Account</Link><button type="button" disabled={busy} onClick={leave} className={item}><LogOut size={18} aria-hidden="true" />{busy ? "Saving first" : "Sign out"}</button></div></div>
    </details>{ask}</>
  );
}
