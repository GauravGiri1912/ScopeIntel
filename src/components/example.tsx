"use client";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import clientPage from "@/assets/client-page.webp";
import overview from "@/assets/overview.webp";
import { StatusMark } from "./ui";

/** A worked example written by the team, and labelled as one. The real tool never uses these lines. */
const MOMENTS = [
  { scene: "A customer cancels the night before.", ask: "Do they get their money back?", options: ["Yes, all of it", "They can change the date", "No money back"], risk: "The cake is already baked, and refunds were never priced." },
  { scene: "A regular customer phones to order.", ask: "Does that order go in the same list?", options: ["Yes, we add it", "No, we keep a notebook"], risk: "Two lists, and one Saturday cake is forgotten." },
  { scene: "The Diwali menu is ready.", ask: "Who puts it online?", options: ["We do it", "You do it for a fee"], risk: "The client expects it free, every season." },
];

export function Example() {
  const [picked, setPicked] = useState<Record<number, string>>({});
  const done = Object.keys(picked).length;
  return (
    <>
      <section aria-labelledby="example-title" className="mx-auto max-w-6xl px-4 pt-14 pb-16 sm:px-6 sm:pt-20">
        <div className="max-w-2xl"><h2 id="example-title" className="text-3xl font-extrabold sm:text-4xl">Clear words can still hide an argument</h2>
          <p className="mt-3 text-lg text-soft">Here is an example we wrote. The client’s sentence is perfectly clear. Now live with it for a month, and answer as the client.</p></div>
        <div className="mt-8 grid gap-8 lg:grid-cols-[.8fr_1.4fr] lg:gap-12">
          <div className="lg:sticky lg:top-8 lg:self-start">
            <p className="font-display text-2xl leading-snug font-semibold sm:text-[1.75rem]">We need a website for our bakery. <span className="said">Customers can order cakes online.</span> Opening on 14 March.</p>
            <p className="mt-5 flex items-center gap-2.5 font-semibold" aria-live="polite"><StatusMark kind={done === MOMENTS.length ? "confirmed" : "unclear"} />{done === MOMENTS.length ? "All three are settled. Now you can price it." : `${MOMENTS.length - done} of ${MOMENTS.length} moments have no answer yet`}</p>
          </div>
          <ul className="space-y-3">{MOMENTS.map((m, i) => (
            <li key={m.scene} className="card flex gap-3.5 p-4 sm:p-5"><StatusMark key={picked[i] ? "y" : "n"} pop={!!picked[i]} kind={picked[i] ? "confirmed" : "unclear"} size={28} />
              <div className="min-w-0 flex-1"><p className="font-display text-xl leading-snug font-bold">{m.scene}</p><p className="mt-0.5 text-lg">{m.ask}</p>
                {picked[i] ? <p className="mt-2.5 flex flex-wrap items-center gap-x-3"><span className="said swipe">{picked[i]}</span><button type="button" className="btn-quiet" onClick={() => setPicked((p) => { const n = { ...p }; delete n[i]; return n; })}>Change</button></p>
                  : <><p className="mt-1 text-[0.9375rem] text-soft">If nobody asks: {m.risk}</p><div className="mt-3 flex flex-wrap gap-2">{m.options.map((o) => <button key={o} type="button" onClick={() => setPicked((p) => ({ ...p, [i]: o }))} className="min-h-11 rounded-ctl bg-ask-soft px-3.5 text-left font-semibold text-ask hover:bg-peri hover:text-ink">{o}</button>)}</div></>}
              </div></li>))}</ul>
        </div>
      </section>
      <section aria-labelledby="look-title" className="on-dark overflow-hidden bg-ink text-white">
        <div className="mx-auto max-w-6xl px-4 pt-14 sm:px-6 sm:pt-20">
          <div className="max-w-2xl"><h2 id="look-title" className="text-3xl font-extrabold sm:text-4xl">You see what is safe to price. Your client sees a few taps.</h2>
            <p className="mt-3 text-lg text-white/85">Both pictures are from the sample project in this app.</p></div>
          <div className="mt-9 flex items-end gap-5 sm:gap-8">
            <Image src={overview} alt="Overview of the sample project: You can price it, with conditions. One of six situations was settled before the client was asked, three are settled now." sizes="(min-width: 1152px) 800px, 100vw" className="min-w-0 flex-1 rounded-t-xl ring-1 ring-white/20 max-sm:hidden" />
            <Image src={clientPage} alt="The client’s page on a phone: You have 6 quick questions. The first asks if around ₹60,000 is a firm limit, with answers to tap." sizes="(min-width: 640px) 270px, 80vw" className="w-[26%] min-w-56 shrink-0 rounded-t-2xl max-sm:mx-auto max-sm:w-4/5" />
          </div>
        </div>
      </section>
      <section aria-labelledby="how-title" className="bg-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[.8fr_1.4fr] lg:gap-12">
          <h2 id="how-title" className="text-3xl font-extrabold sm:text-4xl">What happens to your client’s message</h2>
          <ol className="divide-y divide-line">{[
            ["Your project is tested", "AI fits seven kinds of everyday trouble to this project. A moment passes only when the client’s own words settle it, and code checks the quote."],
            ["Your client gets a short list", "You choose the questions and send one link. They tap answers on their phone. No account, no technical words."],
            ["The same test runs again", "You see what is settled, what opened up again and what else a change touches. Nothing enters the brief until you accept it."],
            ["You get a brief you can price", "Scope, decisions, agreed behaviour and open points, each with its proof. Print it, or save it as a PDF."],
            ["Your client says yes to one version", "Later wishes are compared with it. You decide what is part of the price and what is extra work."],
          ].map(([t, d], i) => <li key={t} className="flex gap-5 py-5 first:pt-0"><span className="font-display text-3xl font-extrabold text-line-2 tabular-nums" aria-hidden="true">{i + 1}</span><div><h3 className="text-xl font-bold">{t}</h3><p className="mt-1 max-w-xl text-soft">{d}</p></div></li>)}</ol>
        </div>
      </section>
      <footer className="border-t border-line bg-white"><div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-6 gap-y-2 px-4 py-6 text-[0.9375rem] text-soft sm:px-6"><p>Made by team hg6962250 for the HackTheFuture hackathon.</p><Link href="/about" className="font-semibold underline underline-offset-4">How it works, limits and privacy</Link></div></footer>
    </>
  );
}
