"use client";
import { ArrowRight, FolderOpen, RotateCcw } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import clientPage from "@/assets/client-page.webp";
import agreed from "@/assets/story-agreed.webp";
import round from "@/assets/story-round.webp";
import verdict from "@/assets/story-verdict.webp";
import { WatchDemo } from "./demo";
import { Header } from "./header";
import { useSample } from "./sample";
import { Logo, StatusMark } from "./ui";

const WRAP = "mx-auto max-w-[84rem] px-4 sm:px-8";

export function Landing() {
  return (
    <><Header />
      <main id="main"><Hero /><Story /><Trust /><Tour /><Close /></main>
      <Footer /></>
  );
}

function Hero() {
  const sample = useSample();
  return (
    <section className="on-dark ruled relative overflow-clip bg-ink pb-16 text-white lg:pb-28">
      <div className={WRAP}>
        <h1 className="rise pt-10 text-[clamp(3.1rem,10.2vw,9.4rem)] leading-[.9] font-extrabold tracking-[-0.035em] sm:pt-14">Try the project before you build it</h1>
        <div className="mt-9 grid gap-10 lg:mt-12 lg:grid-cols-[minmax(0,.82fr)_minmax(0,1.18fr)] lg:gap-16">
          <div className="lg:pt-4">
            <p className="max-w-md text-xl leading-relaxed text-white/85">Your client sends a short message and wants a price. ScopeIntel finds what nobody has decided yet, gets the answers, and gives you a brief you can price.</p>
            <div className="mt-8 flex flex-wrap items-center gap-3"><Link href="/new" className="btn-mark min-h-13 px-6 text-lg">Test a client message<ArrowRight size={20} aria-hidden="true" /></Link><WatchDemo /></div>
            <button type="button" disabled={!sample.ready} onClick={sample.open} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg font-semibold text-white/90 underline decoration-white/40 underline-offset-4 hover:decoration-white"><FolderOpen size={18} aria-hidden="true" />{sample.opening ? "Opening" : "Open a sample project"}</button>
            {sample.failed && <p role="alert" className="mt-1">The sample could not be opened. Please try again.</p>}
            <p className="mt-6 max-w-sm text-[0.9375rem] text-white/75">For freelancers and small teams. Free, and no account needed to try it.</p>
          </div>
          <Stage />
        </div>
      </div>
    </section>
  );
}

/** Written by the team, and labelled as an example. The real tool never uses these lines. */
const MOMENTS = [
  { scene: "A customer cancels the night before.", ask: "Do they get their money back?", options: ["Yes, all of it", "They can change the date", "No"] },
  { scene: "The last cake sells at four o’clock.", ask: "How do people online know?", options: ["It shows as sold out", "They call us"] },
  { scene: "The Diwali menu is ready.", ask: "Who puts it online?", options: ["We do it ourselves", "You do it, for a fee"] },
];
/** The product's idea in one minute: the visitor plays the client. */
function Stage() {
  const [said, setSaid] = useState<(string | null)[]>([null, null, null]);
  const left = said.filter((x) => !x).length, at = said.findIndex((x) => !x);
  const first = useRef<HTMLButtonElement>(null), again = useRef<HTMLButtonElement>(null), touched = useRef(false);
  // The tapped button disappears, so the focus moves on with the visitor.
  useEffect(() => { if (touched.current) (left ? first : again).current?.focus({ preventScroll: true }); }, [left]);
  const answer = (i: number, o: string | null) => { touched.current = true; setSaid((s) => s.map((x, k) => (k === i ? o : x))); };
  return (
    <section aria-label="Try it: you are the client" className="light rise overflow-hidden rounded-[22px] bg-white text-ink shadow-[0_40px_90px_-30px_rgb(0_0_0/.65)]" style={{ animationDelay: "120ms" }}>
      <div className="px-5 pt-5 sm:px-8 sm:pt-7"><p className="text-[0.9375rem] text-muted">An example we wrote. A client’s message:</p>
        <p className="mt-2 font-display text-[1.45rem] leading-snug font-semibold sm:text-[1.8rem]">We need a website for our bakery. <span className="said swipe [animation-delay:.7s]">Customers can order cakes online.</span> Opening on 14 March.</p></div>
      <div className="mt-6 border-t border-line px-5 pt-5 pb-2 sm:px-8"><h2 className="text-lg font-bold">Perfectly clear. Now live with it for a month.</h2>
        <ol className="mt-1 divide-y divide-line">{MOMENTS.map((m, i) => (
          <li key={m.scene} style={{ animationDelay: `${1150 + i * 240}ms` }} className="rise flex gap-3.5 py-4"><StatusMark key={said[i] ? "y" : "n"} pop={!!said[i]} kind={said[i] ? "confirmed" : "unclear"} size={26} />
            <div className="min-w-0 flex-1 sm:flex sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-x-6"><p className="text-[1.0625rem]"><b className="font-semibold">{m.scene}</b> {m.ask}</p>
              {said[i] && <p className="mt-1.5 sm:mt-0"><span className="said swipe font-semibold">{said[i]}</span></p>}
              {i === at && <div className="rise mt-3 flex w-full flex-wrap gap-2">{m.options.map((o, k) => <button key={o} ref={k ? undefined : first} type="button" onClick={() => answer(i, o)} className="min-h-11 rounded-ctl bg-ask-soft px-4 font-semibold text-ask transition-colors hover:bg-ask hover:text-white">{o}</button>)}</div>}</div></li>))}</ol></div>
      <div aria-live="polite" className={`flex min-h-18 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors duration-500 sm:px-8 ${left ? "bg-stop-soft" : "bg-mint"}`}><p className="font-display text-xl font-bold sm:text-2xl">{left ? "Not safe to price yet" : "Now you can price it"}</p><p className="text-soft">{left === 3 ? "You are the client. Tap an answer." : left ? `${left} still open` : "Three taps, before the work began."}</p>
        {left < 3 && <button ref={again} type="button" className="btn-quiet ml-auto min-h-11 text-ink" onClick={() => { touched.current = true; setSaid([null, null, null]); }}><RotateCcw size={16} aria-hidden="true" />Start over</button>}</div>
    </section>
  );
}

const STORY: { title: string; text: string; pic: StaticImageData; alt: string; phone?: boolean }[] = [
  { title: "It lives with the project first", text: "ScopeIntel walks through ordinary days after launch: a cancelled order, an empty shelf, a new price. A moment passes only when your client’s own words settle it.", pic: verdict, alt: "The sample project after the first message: Not safe to price yet, with the everyday situations nobody has decided." },
  { title: "Your client taps a few answers", text: "You pick the questions and send one link yourself, for example on WhatsApp. It opens on any phone, in English or Hindi, without an account.", pic: clientPage, phone: true, alt: "The client’s page on a phone. The first question asks if around ₹60,000 is a firm limit, with answers to tap." },
  { title: "A change shows what else it touches", text: "The opening moved? The deadline opens again, together with every line that depends on it. Nothing enters the brief until you accept it.", pic: round, alt: "The client’s answers in the sample project. The deadline changed, and the lines it touches are listed below it." },
  { title: "You both say yes to one version", text: "Scope, open points and your price in one brief, with your client’s name under it. Every later wish is compared with that version.", pic: agreed, alt: "The brief of the sample project, with a field for the price and a button that asks the client to agree." },
];
const Picture = ({ s, eager }: { s: (typeof STORY)[number]; eager?: boolean }) => (
  <div className={`flex aspect-[5/4] items-end justify-center overflow-hidden rounded-[22px] bg-ink ${s.phone ? "px-6 pt-8" : "p-[4.5%]"}`}><Image src={s.pic} alt={s.alt} loading={eager ? "eager" : "lazy"} sizes={s.phone ? "340px" : "(min-width: 1024px) 760px, 100vw"} className={s.phone ? "max-h-none w-[min(21rem,78%)] self-start rounded-t-[26px] ring-8 ring-white/12" : "h-full w-full rounded-xl object-cover object-left-top"} /></div>
);
function Story() {
  const [on, setOn] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  useEffect(() => {
    const seen = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) setOn(Number((e.target as HTMLElement).dataset.i)); }, { rootMargin: "-45% 0px -45% 0px" });
    items.current.forEach((x) => x && seen.observe(x));
    return () => seen.disconnect();
  }, []);
  return (
    <section aria-labelledby="story-title" className={`${WRAP} pt-20 pb-20 sm:pt-32 lg:pb-8`}>
      <h2 id="story-title" className="max-w-4xl text-[clamp(2.3rem,5.4vw,4.6rem)] leading-[.98] font-extrabold tracking-[-0.025em]">From one short message to a price you can stand behind</h2>
      <p className="mt-5 text-lg text-soft">All pictures are from the sample project in this app.</p>
      <div className="mt-12 lg:grid lg:grid-cols-[minmax(0,.7fr)_minmax(0,1.3fr)] lg:gap-20">
        <ol className="space-y-16 lg:space-y-0">{STORY.map((s, i) => (
          <li key={s.title} data-i={i} ref={(e) => { items.current[i] = e; }} className="flex flex-col justify-center lg:min-h-[74vh]"><div className={`border-l-4 pl-6 transition-colors duration-500 ${on === i ? "lg:border-ink" : "lg:border-line lg:text-soft"} border-ink`}><h3 className="text-[1.75rem] font-bold sm:text-4xl">{s.title}</h3><p className="mt-3 max-w-md text-lg text-soft">{s.text}</p></div>
            <div className="mt-7 lg:hidden"><Picture s={s} /></div></li>))}</ol>
        <div className="max-lg:hidden"><div className="sticky top-[max(1.5rem,calc(50vh-20rem))] mt-[calc(37vh-20rem)] grid">{STORY.map((s, i) => <div key={s.title} aria-hidden={on !== i} className={`col-start-1 row-start-1 transition-[opacity,transform] duration-500 ${on === i ? "" : "translate-y-3 opacity-0"}`}><Picture s={s} eager={i === 0} /></div>)}</div></div>
      </div>
    </section>
  );
}

/** What the gate in src/lib/gate.ts really does with these lines. A unit test holds the table to it. */
const REFUSED: { ai: string; pre?: string; quote: string; post?: string; result: string; kind: "unclear" | "confirmed" }[] = [
  { ai: "The budget is ₹60,000", pre: "Budget is ", quote: "around ₹60,000", post: ".", result: "Stays a question. “Around” is not a limit.", kind: "unclear" },
  { ai: "Customers pay on the site", pre: "We ", quote: "don’t need payments", post: " on the site.", result: "The client’s own words are shown, with the “not”.", kind: "confirmed" },
  { ai: "Ready by the end of March", quote: "Opening on 14 March", post: ".", result: "Needs proof. Without the client’s words, it is refused.", kind: "unclear" },
];
function Trust() {
  return (
    <section aria-labelledby="trust-title" className="bg-white"><div className={`${WRAP} grid gap-12 py-20 sm:py-32 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] lg:gap-20`}>
      <div><h2 id="trust-title" className="text-[clamp(2.3rem,5vw,4.2rem)] leading-[.98] font-extrabold tracking-[-0.025em]">AI suggests.<br />Code checks.<br />Your client decides.</h2>
        <p className="mt-6 max-w-md text-lg text-soft">An AI that sounds sure is a risk when money depends on it. So no AI claim is shown as agreed until plain code has found your client’s exact words for it.</p>
        <Link href="/about" className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold underline decoration-line-2 underline-offset-4 hover:decoration-ink">See all five checks<ArrowRight size={18} aria-hidden="true" /></Link></div>
      <div className="lg:pt-3"><p className="text-soft">Three examples we wrote:</p>
        <ul className="mt-3 divide-y divide-line border-y border-line">{REFUSED.map((r) => <li key={r.ai} className="grid gap-x-8 gap-y-2.5 py-6 sm:grid-cols-2"><p className="text-soft"><span className="block text-sm text-muted">AI claims</span><span className="font-display text-xl font-semibold">{r.ai}</span></p><p><span className="block text-sm text-muted">Client wrote</span><span className="font-display text-xl font-semibold">{r.pre}<span className="said">{r.quote}</span>{r.post}</span></p><p className="flex items-center gap-2.5 font-semibold sm:col-span-2"><StatusMark kind={r.kind} size={22} />{r.result}</p></li>)}</ul></div>
    </div></section>
  );
}

const STEPS = [
  ["Open the sample project", "A real AI run on a bakery’s message, recorded and labelled. It opens at once."],
  ["See why it is not safe to price", "Open Test for the everyday situations. Click a yellow quote to find it in the message."],
  ["Bring in the client’s answers", "Press “Skip to the client’s answers”, or make a link and answer it yourself on your phone."],
  ["Accept, then open the brief", "One date has changed. See what it touches, then compare before and after."],
];
/** For judges and anyone else with five minutes. */
function Tour() {
  const sample = useSample();
  return (
    <section id="tour" aria-labelledby="tour-title" className="on-dark bg-ink text-white"><div className={`${WRAP} py-20 sm:py-28`}>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6"><h2 id="tour-title" className="max-w-2xl text-[clamp(2.3rem,5vw,4.2rem)] leading-[.98] font-extrabold tracking-[-0.025em]">See all of it in four steps</h2><div className="flex flex-wrap gap-3"><button type="button" disabled={!sample.ready} onClick={sample.open} className="btn-mark min-h-13 px-6 text-lg">{sample.opening ? "Opening" : "Start the tour"}<ArrowRight size={20} aria-hidden="true" /></button></div></div>
      <ol className="mt-12 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">{STEPS.map(([t, d], i) => <li key={t} className="border-t-2 border-white/30 pt-5"><span aria-hidden="true" className="font-display text-5xl font-extrabold text-peri tabular-nums">{i + 1}</span><h3 className="mt-4 text-xl font-bold">{t}</h3><p className="mt-2 text-white/80">{d}</p></li>)}</ol>
      <p className="mt-10 text-white/75">No account, no key and no typing. If the AI service is busy, the tour still works.</p>
    </div></section>
  );
}

const Close = () => (
  <section aria-labelledby="close-title" className={`${WRAP} py-24 sm:py-36`}><h2 id="close-title" className="max-w-5xl text-[clamp(2.6rem,7.4vw,6.6rem)] leading-[.94] font-extrabold tracking-[-0.03em]">What did your client forget to say?</h2>
    <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3"><Link href="/new" className="btn-main min-h-13 px-6 text-lg">Paste the message<ArrowRight size={20} aria-hidden="true" /></Link><Link href="/signup" className="inline-flex min-h-11 items-center font-semibold underline decoration-line-2 underline-offset-4 hover:decoration-ink">Create an account</Link></div></section>
);
const Footer = () => (
  <footer className="border-t border-line bg-white"><div className={`${WRAP} flex flex-wrap items-center justify-between gap-x-10 gap-y-5 py-9`}><div><Logo /><p className="mt-2 text-[0.9375rem] text-soft">Made by team hg6962250 for the HackTheFuture hackathon.</p></div>
    <nav aria-label="Footer" className="flex flex-wrap gap-x-6 font-semibold">{[["/about", "How it works"], ["/about#privacy", "Your data"], ["/projects", "Projects"], ["/login", "Sign in"]].map(([h, t]) => <Link key={h} href={h} className="inline-flex min-h-11 items-center hover:underline">{t}</Link>)}</nav></div></footer>
);
