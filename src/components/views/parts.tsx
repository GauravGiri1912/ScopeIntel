"use client";
/** Small pieces that several views share. */
import { useState } from "react";
import type { Evidence, Origin } from "@/lib/schema";
import { replyLabel, useProject } from "../project";
import { Said } from "../ui";

export const ViewTitle = ({ title, intro, children }: { title: string; intro: string; children?: React.ReactNode }) => (
  <div className="no-print mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-3"><div className="max-w-2xl"><h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1><p className="mt-2 text-soft">{intro}</p></div>{children}</div>
);

export const OriginTag = ({ o }: { o: Origin }) => (o === "client" ? null : <span className="tag bg-ink/7 text-soft">{o === "user" ? "Added by you" : "Edited by you"}</span>);

/** The client's words, with the reply they came from. */
export function Proof({ e }: { e: Evidence }) {
  const { b, show } = useProject();
  return <Said e={e} onShow={show} from={e.msg ? replyLabel(b, e.msg) : undefined} />;
}

/** Saves when the user leaves the box or presses Enter, so a row never jumps while they type. */
export function Answer({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  return <Draft key={value} value={value} onChange={onChange} label={label} placeholder={placeholder} />;
}
function Draft({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  const [text, setText] = useState(value);
  const save = () => { if (text.trim() !== value.trim()) onChange(text.trim()); };
  return <input value={text} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }} aria-label={label} placeholder={placeholder} maxLength={600} className="field min-h-11 min-w-0" />;
}
