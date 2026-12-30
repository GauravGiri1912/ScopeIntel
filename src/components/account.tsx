"use client";
import { ArrowRight, Download, Eye, EyeOff, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { likelyAddress } from "@/lib/mail";
import { ApiError, createAccount, newPassword, openAccount, recoverAccount, removeAccount } from "@/lib/client-api";
import { settle, signedIn, signedOut, useAccount, useSaveState } from "@/lib/store";
import { Header, useSignOut } from "./header";
import { CopyButton, Logo, StatusMark } from "./ui";

const said = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Please try again.");

function Field({ label, hint, type = "text", ...rest }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [show, setShow] = useState(false);
  const secret = type === "password";
  return (
    <div><label htmlFor={id} className="font-semibold">{label}</label>
      <div className="relative mt-1.5"><input id={id} type={secret && show ? "text" : type} aria-describedby={hint ? `${id}-hint` : undefined} required className={`field min-h-12 ${secret ? "pr-13" : ""}`} {...rest} />
        {secret && <button type="button" aria-label={show ? "Hide the password" : "Show the password"} onClick={() => setShow(!show)} className="absolute inset-y-0 right-1 my-auto grid size-11 place-items-center rounded-lg text-soft hover:text-ink">{show ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}</button>}</div>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">{hint}</p>}</div>
  );
}
const Submit = ({ busy, children }: { busy: boolean; children: React.ReactNode }) => (
  <button type="submit" disabled={busy} className="btn-main min-h-12 w-full">{busy ? <LoaderCircle size={19} className="animate-spin" aria-label="One moment" /> : children}</button>
);
const Wrong = ({ text }: { text: string }) => (text ? <p role="alert" className="rounded-xl bg-stop-soft px-4 py-3 font-semibold">{text}</p> : null);

/** What the way back from Google can say. The address holds only the short name, never a text of somebody else. */
const PROBLEMS: Record<string, string> = {
  cancelled: "Nothing was changed, because Google was closed before the end.",
  expired: "That took too long, or it was started in another browser. Please try again.",
  busy: "That is a lot of tries in a short time. Please wait a few minutes.",
  google: "Google could not confirm your address right now. Please try again.",
  different: "That is another Google account. Choose the one with the same email as this account.",
  taken: "That Google account already belongs to another ScopeIntel account.",
};
const G = () => <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24s.92 7.54 2.56 10.78z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /></svg>;
function WithGoogle({ next, children }: { next: string; children: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  // Work that is still on its way must reach the server before this page is left.
  // A full page load, because this route sends the browser on to Google.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  const go = async () => { setBusy(true); await settle(); location.assign(`/api/account/google?next=${encodeURIComponent(next)}`); };
  // Coming back with the browser's Back button shows the page as it was left.
  useEffect(() => { const on = () => setBusy(false); addEventListener("pageshow", on); return () => removeEventListener("pageshow", on); }, []);
  return <button type="button" disabled={busy} onClick={() => void go()} className="btn min-h-12 border border-line-2 bg-white text-ink hover:bg-canvas"><G />{busy ? "Opening Google" : children}</button>;
}

/** The form on paper, and beside it the one thought the product is about. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <main id="main" className="flex flex-col bg-white px-5 py-6 sm:px-10"><Logo /><div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">{children}</div></main>
      <aside aria-label="An example we wrote" className="on-dark relative hidden overflow-hidden bg-ink p-14 text-white lg:flex lg:flex-col lg:justify-center xl:p-20">
        <p className="text-white/75">A client writes</p>
        <p className="mt-4 max-w-xl font-display text-[clamp(2.4rem,4vw,3.9rem)] leading-[1.06] font-extrabold tracking-tight"><span className="said swipe text-ink">Customers can order cakes online.</span></p>
        <ul className="mt-12 max-w-lg space-y-4 text-lg">{["Who gets the money back when an order is cancelled?", "What happens when the cakes run out at four o’clock?", "Who changes the prices next month?"].map((q, i) => <li key={q} style={{ animationDelay: `${600 + i * 220}ms` }} className="rise flex gap-3.5"><StatusMark kind="unclear" size={26} />{q}</li>)}</ul>
        <p className="mt-12 max-w-md text-white/75">Your account keeps every message, answer and agreed version in one place, on every device.</p>
      </aside>
    </div>
  );
}

/** Shown once. No email is ever sent, so this code is the only way back. */
function Recovery({ code, email, onDone }: { code: string; email: string; onDone: () => void }) {
  const [kept, setKept] = useState(false);
  const save = () => {
    const url = URL.createObjectURL(new Blob([`ScopeIntel recovery code\n${email}\n\n${code}\n\nUse it once at "Forgot your password?". Keep it somewhere safe.\n`], { type: "text/plain" }));
    Object.assign(document.createElement("a"), { href: url, download: "scopeintel-recovery-code.txt" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="rise"><h1 className="text-4xl font-extrabold">Keep this code</h1><p className="mt-3 text-soft">ScopeIntel never sends emails. If you forget your password, this code is the only way back into your account. It is shown once.</p>
      <p data-testid="recovery" className="mt-6 rounded-xl border border-line bg-canvas px-4 py-5 text-center font-display text-[1.35rem] font-bold tracking-wide tabular-nums sm:text-2xl">{code}</p>
      <div className="mt-3 flex flex-wrap gap-2"><CopyButton text={() => code} what="recovery code" className="btn-line" /><button type="button" className="btn-line" onClick={save}><Download size={18} aria-hidden="true" />Save as a file</button></div>
      <label className="mt-6 flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} className="size-5 accent-ink" />I have saved my code</label>
      <button type="button" disabled={!kept} onClick={onDone} className="btn-main mt-3 min-h-12 w-full">Go to my projects<ArrowRight size={18} aria-hidden="true" /></button></div>
  );
}

export function Entry({ mode, next, google = false, problem = "" }: { mode: "login" | "signup" | "reset"; next: string; google?: boolean; problem?: string }) {
  const router = useRouter();
  const account = useAccount(), save = useSaveState();
  const [x, setX] = useState({ name: "", email: "", password: "", code: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(PROBLEMS[problem] ?? "");
  const [code, setCode] = useState("");
  const [going, setGoing] = useState(false);
  // Someone who is signed in already has nothing to do here.
  useEffect(() => { if (account && !busy && !code && !going) router.replace(next); }, [account, busy, code, going, next, router]);
  const set = (k: keyof typeof x) => ({ name: k, value: x[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => { setX({ ...x, [k]: e.target.value }); setError(""); } });
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      // Work that is still on its way must reach the server first, or it could not join the account.
      await settle();
      const r = mode === "login" ? await openAccount(x) : mode === "signup" ? await createAccount(x) : await recoverAccount(x);
      if ("recovery" in r) setCode(String(r.recovery)); else setGoing(true);
      await signedIn(r.account);
      if (!("recovery" in r)) router.replace(next);
    } catch (e) { setError(said(e)); }
    setBusy(false);
  };
  const to = (p: string) => `${p}${next === "/projects" ? "" : `?next=${encodeURIComponent(next)}`}`;
  const better = mode === "signup" ? likelyAddress(x.email) : null;
  const link = "font-semibold text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink";
  if (code) return <Shell><Recovery code={code} email={x.email} onDone={() => { setGoing(true); router.replace(next); }} /></Shell>;
  return (
    <Shell>
      <h1 className="text-4xl font-extrabold sm:text-5xl">{{ login: "Welcome back", signup: "Create your account", reset: "Set a new password" }[mode]}</h1>
      <p className="mt-3 text-lg text-soft">{{ login: "Your projects are waiting where you left them.", signup: "Open your projects on every device. Work you started in this browser comes along.", reset: "Use the recovery code you saved when you made the account." }[mode]}</p>
      {save === "browser" ? <p className="mt-7 rounded-xl bg-ask-soft px-4 py-3">This copy of ScopeIntel has no database, so accounts are switched off. Projects are saved in this browser.</p> : (
        <>{google && mode !== "reset" && <div className="mt-8 grid"><WithGoogle next={next}>Continue with Google</WithGoogle><p className="mt-2 text-sm text-muted">Google confirms that the email is yours. We get only your name and email.</p>
          <p className="mt-6 flex items-center gap-4 text-soft before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or with a password</p></div>}
        <form onSubmit={(e) => void send(e)} className={`${google && mode !== "reset" ? "mt-5" : "mt-8"} space-y-5`}>
          {mode === "signup" && <Field label="Your name" autoComplete="name" maxLength={80} {...set("name")} />}
          <Field label="Email" type="email" autoComplete="username" inputMode="email" maxLength={200} hint={mode === "signup" ? "Only used to sign in. We never send emails." : undefined} {...set("email")} />
          {better && <p role="status" className="rounded-xl bg-ask-soft px-4 py-2.5">Did you mean <b className="font-semibold wrap-break-word">{better}</b>? <button type="button" className="min-h-8 font-semibold underline underline-offset-4" onClick={() => setX({ ...x, email: better })}>Yes, use it</button></p>}
          {mode === "reset" && <Field label="Recovery code" autoComplete="off" spellCheck={false} maxLength={60} {...set("code")} />}
          <Field label={mode === "reset" ? "New password" : "Password"} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? undefined : 8} maxLength={200} hint={mode === "login" ? undefined : "At least 8 characters. Three random words work well."} {...set("password")} />
          <Wrong text={error} />
          <Submit busy={busy}>{{ login: "Sign in", signup: "Create account", reset: "Save and sign in" }[mode]}</Submit>
        </form></>)}
      <div className="mt-7 space-y-2 text-soft">
        {mode === "login" && <><p>New here? <Link href={to("/signup")} className={link}>Create an account</Link></p><p><Link href="/reset" className={link}>Forgot your password?</Link></p></>}
        {mode === "signup" && <p>Already have one? <Link href={to("/login")} className={link}>Sign in</Link></p>}
        {mode === "reset" && <p><Link href="/login" className={link}>Back to sign in</Link></p>}
        <p>No account needed to try it. <Link href="/new" className={link}>Test a message now</Link></p>
      </div>
    </Shell>
  );
}

export function AccountPage({ google = false, problem = "" }: { google?: boolean; problem?: string }) {
  const account = useAccount();
  const { busy: leaving, leave, ask } = useSignOut();
  const router = useRouter();
  const [pass, setPass] = useState({ current: "", password: "" });
  const [bye, setBye] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ at: "pass" | "bye"; ok: boolean; text: string } | null>(null);
  const run = (at: "pass" | "bye", f: () => Promise<void>) => async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setNote(null); try { await f(); } catch (x) { setNote({ at, ok: false, text: said(x) }); } setBusy(false); };
  const says = (at: "pass" | "bye") => note?.at === at && <p role={note.ok ? "status" : "alert"} className={`rounded-xl px-4 py-3 font-semibold ${note.ok ? "bg-good-soft" : "bg-stop-soft"}`}>{note.text}</p>;
  return (
    <><Header />
      <main id="main" className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="text-4xl font-extrabold">Account</h1>
        {account === undefined ? <div className="card working mt-7 h-40" role="status" aria-label="Loading" /> : account === null ? <div className="card mt-7 px-6 py-12 text-center"><h2 className="text-2xl font-bold">You are not signed in</h2><Link href="/login?next=/account" className="btn-main mt-5">Sign in</Link></div> : <>
          <section className="card mt-7 flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-6"><p className="min-w-0"><b className="block truncate font-display text-xl font-bold">{account.name}</b><span className="block truncate text-soft">{account.email}</span></p><button type="button" className="btn-line" disabled={leaving} onClick={leave}>{leaving ? "Saving first" : "Sign out"}</button>
            <div data-testid="confirmed" className="flex w-full flex-wrap items-center justify-between gap-3 border-t border-line pt-4"><p className="flex items-center gap-2.5"><StatusMark kind={account.confirmed ? "confirmed" : "unclear"} size={24} /><span><b className="font-semibold">{account.confirmed ? "Email confirmed by Google" : "Email not confirmed"}</b>{!account.confirmed && google && <span className="block text-soft">Check that it has no typing mistake, or let Google confirm it.</span>}</span></p>{!account.confirmed && google && <WithGoogle next="/account">Confirm with Google</WithGoogle>}</div>
            {problem === "replaced" ? <p role="status" className="w-full rounded-xl bg-ask-soft px-4 py-3">This email already had an account, but nobody had confirmed the address. Google has now confirmed that it is yours. The old password and recovery code no longer work, so sign in with Google from now on.</p> : PROBLEMS[problem] && <p role="alert" className="w-full rounded-xl bg-stop-soft px-4 py-3 font-semibold">{PROBLEMS[problem]}</p>}</section>
          {account.hasPassword && <section aria-labelledby="pass-title" className="card mt-4 px-5 py-6 sm:px-6"><h2 id="pass-title" className="text-xl font-bold">Change your password</h2><p className="mt-1 text-soft">Your other devices are signed out. Your recovery code stays the same.</p>
            <form className="mt-5 max-w-md space-y-4" onSubmit={(e) => void run("pass", async () => { await newPassword(pass); setPass({ current: "", password: "" }); setNote({ at: "pass", ok: true, text: "Your password is changed." }); })(e)}>
              <input type="text" hidden readOnly autoComplete="username" value={account.email} />
              <Field label="Current password" type="password" autoComplete="current-password" maxLength={200} value={pass.current} onChange={(e) => setPass({ ...pass, current: e.target.value })} />
              <Field label="New password" type="password" autoComplete="new-password" minLength={8} maxLength={200} hint="At least 8 characters." value={pass.password} onChange={(e) => setPass({ ...pass, password: e.target.value })} />
              {says("pass")}<button type="submit" className="btn-main" disabled={busy}>Change password</button></form></section>}
          <section aria-labelledby="bye-title" className="card mt-4 px-5 py-6 sm:px-6"><h2 id="bye-title" className="text-xl font-bold">Delete your account</h2><p className="mt-1 text-soft">All your projects, client links and answers are deleted at once. This cannot be undone. You can <Link href="/projects" className="font-semibold underline underline-offset-4">save a backup</Link> first.</p>
            <form className="mt-5 max-w-md space-y-4" onSubmit={(e) => void run("bye", async () => { await removeAccount(bye); signedOut(); router.push("/"); })(e)}>
              <Field {...(account.hasPassword ? { label: "Your password", type: "password", autoComplete: "current-password" } : { label: "Your email, to be sure", type: "email", autoComplete: "off", hint: account.email })} maxLength={200} value={bye} onChange={(e) => setBye(e.target.value)} />
              {says("bye")}<button type="submit" className="btn bg-stop text-white hover:bg-[#8f0f3b]" disabled={busy}>Delete my account</button></form></section></>}
      </main>{ask}</>
  );
}
