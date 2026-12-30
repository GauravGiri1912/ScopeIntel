"use client";
/** Asks who the client is, because only the client's words can prove something. */
import { useState } from "react";
import { clientWords, type Chat, type ChatUse } from "@/lib/chat";

export function ChatPicker({ chat, known = [], onUse, onNot }: { chat: Chat; known?: string[]; onUse: (text: string, use: ChatUse) => void; onNot: () => void }) {
  const [names, setNames] = useState(() => chat.people.map((p) => p.name).filter((n) => known.includes(n)));
  const all = names.length === chat.people.length && names.length > 1;
  const result = names.length && !all ? clientWords(chat, names) : null;
  return (
    <fieldset data-testid="chat" className="mt-3 min-w-0 rounded-xl bg-ask-soft p-4 text-ink">
      <legend className="sr-only">Who is your client?</legend>
      <p aria-hidden="true" className="text-lg font-bold">This is a chat. Who is your client?</p><p className="text-[0.9375rem]">Only their words count as proof. Your own messages are not sent to the AI.</p>
      <ul className="mt-3 max-h-60 space-y-2 overflow-y-auto">{chat.people.map((p) => { const on = names.includes(p.name); return (
        <li key={p.name}><label className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border bg-white px-3.5 py-2.5 ${on ? "border-ink" : "border-transparent"}`}><input type="checkbox" checked={on} onChange={() => setNames(on ? names.filter((n) => n !== p.name) : [...names, p.name])} className="mt-1 size-5 shrink-0 accent-ink" />
          <span className="min-w-0"><span className="font-semibold break-words">{p.name}</span> <span className="text-sm text-soft">{p.count} {p.count === 1 ? "message" : "messages"}</span><span className="line-clamp-1 text-sm break-words text-soft">{p.first}</span></span></label></li>); })}</ul>
      {all && <p role="alert" className="mt-3 font-semibold">Leave yourself out, so your own words do not count as proof.</p>}
      {result && !result.text && <p role="alert" className="mt-3 font-semibold">These messages only say yes or ok. Choose someone else.</p>}
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" className="btn-main" disabled={!result?.text} onClick={() => onUse(result!.text, result!.use)}>Use only their words</button><button type="button" className="btn-quiet" onClick={onNot}>This is not a chat</button></div>
    </fieldset>
  );
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
export function ChatNote({ use }: { use: ChatUse }) {
  return (
    <div data-testid="chat-note" className="text-[0.9375rem]"><p><b className="font-semibold">Only your client’s words, from a chat.</b> {count(use.used, "message")} used, {use.others} by other people left out{use.older > 0 && `, ${use.older} older ones did not fit`}.</p>
      {use.short.length > 0 && <details className="mt-1"><summary className="min-h-9 content-center font-semibold">{count(use.short.length, "short answer")} we did not use</summary><p className="text-soft">“Ok” alone does not prove what it was about. Ask again if it matters.</p>
        <ul className="mt-1 space-y-2">{use.short.map((s, i) => <li key={i} className="break-words"><span className="text-soft">You:</span> {s.you} <span className="block"><span className="text-soft">Client:</span> <span className="said">{s.client}</span></span></li>)}</ul></details>}</div>
  );
}
