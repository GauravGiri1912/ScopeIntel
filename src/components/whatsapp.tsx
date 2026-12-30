"use client";
/** Sharing a client link through WhatsApp's official link. It opens a chat with the message typed. The user reads it and sends it. */
import { ExternalLink, MessageCircle } from "lucide-react";
import { useId, useState } from "react";
import type { Brief } from "@/lib/schema";
import { WORDS, type Lang } from "@/lib/hindi";
import { askText, chatUrl, checkNumber, daysSince, inviteText, onlyHere, remember, remembered } from "@/lib/whatsapp";
import { CopyButton, Switch } from "./ui";

export function ShareWhatsApp({ b, kind, url, at, hindi, dark }: { b: Brief; kind: "questions" | "agree"; url: string; /** When the link was made. */ at: string; hindi?: boolean; dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const [saved] = useState(() => remembered(b.id));
  const [number, setNumber] = useState(saved.client), [name, setName] = useState(saved.name);
  const [own, setOwn] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [again, setAgain] = useState(() => daysSince(at) > 0);
  const id = useId();
  const text = own ?? inviteText({ kind, client: name, from: b.from, title: b.title, url, again, hindi });
  const check = number.trim() ? checkNumber(number) : null;
  const lost = !text.includes(url);
  const ready = check?.ok !== false && !lost && !!text.trim();
  return (
    <>
      <button type="button" aria-expanded={open} aria-controls={id} className={dark ? "btn-mark" : "btn-main"} onClick={() => setOpen(!open)}><MessageCircle size={18} aria-hidden="true" />Share via WhatsApp</button>
      {open && <div id={id} data-testid="whatsapp" className="light order-last w-full basis-full rounded-xl border border-line bg-white p-4 text-ink sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="font-semibold">Client’s WhatsApp number<input type="tel" inputMode="tel" autoComplete="off" value={number} maxLength={30} placeholder="+91 98765 43210" aria-invalid={touched && check?.ok === false} aria-describedby={`${id}-number`} onChange={(e) => setNumber(e.target.value)} onBlur={() => setTouched(true)} className="field mt-1 block font-normal" /></label>
            <p id={`${id}-number`} className="mt-2 text-sm text-soft">{touched && check?.ok === false ? <span role="alert" className="font-semibold text-stop">{check.why}</span> : "Optional. Leave it empty to pick a contact in WhatsApp. The number is saved only in this browser."}</p></div>
          <label className="font-semibold">Client’s name<input value={name} maxLength={60} autoComplete="off" placeholder="Optional" onChange={(e) => setName(e.target.value)} className="field mt-1 block font-normal" /></label></div>
        <div role="radiogroup" aria-label="First time or again" className="mt-4 flex flex-wrap gap-2">{([[false, "First message"], [true, "Reminder"]] as const).map(([v, label]) => (
          <button key={label} type="button" role="radio" aria-checked={again === v} onClick={() => { setAgain(v); setOwn(null); }} className={`min-h-11 rounded-ctl border px-3.5 font-semibold ${again === v ? "border-ink bg-ink text-white" : "border-line-2/70 bg-white hover:border-ink"}`}>{label}</button>))}</div>
        <label className="mt-3 block font-semibold">Message<textarea rows={8} maxLength={2000} value={text} onChange={(e) => setOwn(e.target.value)} className="field mt-1 block resize-y font-normal" /></label>
        {own !== null && <button type="button" className="btn-quiet mt-1 -ml-2" onClick={() => setOwn(null)}>Use the suggested message again</button>}
        {lost && <p role="alert" className="mt-2 font-semibold text-stop">The link is missing, so your client could not open the page.</p>}
        {onlyHere(location.host) && <p data-testid="only-here" className="mt-3 rounded-xl bg-ask-soft px-3.5 py-2.5 text-[0.9375rem]"><b>Only for trying out.</b> ScopeIntel runs on your own computer now, so a client cannot open this link from their phone.</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">{ready
          ? <a href={chatUrl(text, check?.ok ? check.digits : "")} target="_blank" rel="noopener noreferrer" className="btn-main" onClick={() => remember(b.id, { client: number.trim(), name: name.trim() })}>Open WhatsApp<ExternalLink size={17} aria-hidden="true" /></a>
          : <button type="button" className="btn-main" onClick={() => setTouched(true)}>Open WhatsApp<ExternalLink size={17} aria-hidden="true" /></button>}
          {!lost && <CopyButton className="btn-line" label="Copy message" what="message with the link" text={() => text} />}
          <p className="min-w-0 flex-1 basis-52 text-sm text-soft">WhatsApp opens with this message. Check it there and press send yourself.</p></div>
      </div>}
    </>
  );
}

/** Whether the client's page may show the user's own number. Off until the user turns it on. */
export function useContact(project: string) {
  const [state, setState] = useState(() => { const { mine, show } = remembered(project); return { mine, show }; });
  const check = checkNumber(state.mine);
  return {
    ...state, set: (p: Partial<typeof state>) => { setState((s) => ({ ...s, ...p })); remember(project, p); },
    /** Goes to the client's page only when it is switched on and correct. */
    page: state.show && check.ok ? { contact: check.digits } : {},
    problem: state.show && !check.ok ? (state.mine.trim() ? check.why : "Write your WhatsApp number, or switch this off.") : "",
  };
}
export function ContactChoice({ c }: { c: ReturnType<typeof useContact> }) {
  return (
    <div className="mt-3"><Switch on={c.show} label="Let the client contact me on WhatsApp" onChange={(show) => c.set({ show })}>Let the client contact me on WhatsApp</Switch>
      {c.show && <div className="mt-1"><label className="font-semibold">Your WhatsApp number<input type="tel" inputMode="tel" autoComplete="tel" value={c.mine} maxLength={30} placeholder="+91 98765 43210" onChange={(e) => c.set({ mine: e.target.value })} className="field mt-1 block max-w-sm font-normal" /></label>
        <p className="mt-1.5 text-sm text-soft">Everybody who has the link can see this number. It stays on the page until you close the link.</p></div>}</div>
  );
}

/** On the client's page. */
export const ContactLink = ({ digits, from, title, lang = "en" }: { digits: string; from: string; title: string; lang?: Lang }) => (
  <p data-testid="contact" className="mt-10 flex flex-wrap items-center justify-center gap-x-2 text-center text-[0.9375rem] text-soft">{WORDS[lang].unclear}<a href={chatUrl(askText(from, title), digits)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline underline-offset-4"><MessageCircle size={17} aria-hidden="true" />{WORDS[lang].contact(from)}</a></p>
);
