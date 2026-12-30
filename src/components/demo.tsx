"use client";
import { Play, X } from "lucide-react";
import { useRef, useState } from "react";

/** The demo video, loaded only when someone asks for it. */
export function WatchDemo() {
  const box = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn border border-white/50 hover:bg-white/10" onClick={() => { setOpen(true); box.current?.showModal(); }}><Play size={18} aria-hidden="true" />Watch the demo</button>
      <dialog ref={box} aria-label="Demo video" onClose={() => setOpen(false)} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }} className="on-dark m-auto w-[min(72rem,calc(100vw-1.5rem))] max-w-none overflow-visible bg-transparent p-0 text-white backdrop:bg-ink/85">
        <div className="mb-2 flex items-center justify-between gap-4"><p className="font-semibold">The real app with real AI, in about two and a half minutes.</p>
          <button type="button" aria-label="Close the video" title="Close the video" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-white/15" onClick={() => box.current?.close()}><X size={24} aria-hidden="true" /></button></div>
        {open && <video controls autoPlay playsInline preload="metadata" poster="/demo.jpg" className="aspect-video w-full rounded-xl bg-ink"><source src="/demo.mp4" type="video/mp4" /><track kind="captions" src="/demo.vtt" srcLang="en" label="English" /></video>}
      </dialog>
    </>
  );
}
