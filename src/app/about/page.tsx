import type { Metadata } from "next";
import Link from "next/link";
import { BuilderFace } from "@/components/builder-face";
import { StatusMark } from "@/components/ui";
import { BUILDERS } from "@/lib/blindspots";

export const metadata: Metadata = { title: "How it works" };

const CHECKS = [
  ["Found", "The quote must be in the client’s message, word for word."],
  ["Nothing added", "No new number, date, name, tool or feature may slip in."],
  ["Firm", "A maybe, a condition or a question is not a yes."],
  ["Not vague", "“Modern” or “ASAP” can never be Confirmed."],
  ["No conflict", "If two parts disagree, both become Unclear."],
];
const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-12 mb-3 text-2xl font-bold">{children}</h2>;

export default function About() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-display text-[2.1rem] leading-[1.12] sm:text-[2.8rem]">AI suggests. Code decides. The client confirms.</h1>
      <p className="mt-4 text-lg text-ink-soft">Most misunderstandings start with a guess that nobody said out loud. ScopeIntel is for freelancers and small teams who have to reply to a vague request today.</p>

      <H>Three labels</H>
      <ul className="space-y-3">
        <li className="flex gap-3"><StatusMark kind="confirmed" /><p><b>Confirmed.</b> The client wrote it, and code found the exact words. It does not mean the point is final, and it is not a contract.</p></li>
        <li className="flex gap-3"><StatusMark kind="unclear" /><p><b>Unclear.</b> The client mentioned it, but it is vague, uncertain or contradicted.</p></li>
        <li className="flex gap-3"><StatusMark kind="missing" /><p><b>Missing.</b> The message does not say, and the project needs to know.</p></li>
      </ul>

      <H>The Proof Gate</H>
      <p>The AI’s reading is never shown directly. Ordinary code runs five checks on every claim. It can lower a label or put back the client’s own words. It can never raise a label.</p>
      <ol className="mt-4 divide-y divide-line rounded-xl border border-line bg-white">{CHECKS.map(([t, d]) => <li key={t} className="grid gap-x-4 px-5 py-3 sm:grid-cols-[9rem_1fr]"><b>{t}</b><span>{d}</span></li>)}</ol>

      <H>The Blind-Spot Check</H>
      <p>Five AI builders with different jobs plan your project separately. They never see each other’s plans. Code compares them.</p>
      <ul className="my-5 flex flex-wrap gap-x-7 gap-y-4">{BUILDERS.map((b) => <li key={b.id} className="flex flex-col items-center gap-1 text-sm font-semibold"><BuilderFace id={b.id} size={56} />{b.label}</li>)}</ul>
      <p><b>They differ:</b> it is a real choice, so ask the client. <b>They all match:</b> it is a hidden assumption, so say it out loud. In our own test on 26 December 2026, all 140 AI-made plans assumed two rounds of changes, although none of the seven requests mentioned any.</p>
      <p className="mt-3 text-muted">These are AI builders, not real freelancers. Treat a blind spot as something to check, never as a fact.</p>

      <H>When the client replies</H>
      <p>Paste the reply. The AI only points: this sentence belongs to that question. Code checks that the words are really there, that a maybe is not taken as a yes, and which side of a contradiction they name. Your brief stores the client’s own words.</p>
      <p className="mt-3">Each point also shows what else it affects. If the opening moves from 14 March to 20 March, every line that repeated the old date goes back to Unclear. Nothing changes until you accept it, and the original request is never edited.</p>

      <H>Your data</H>
      <p>There are no accounts and no database. Drafts stay in your browser until you delete them. The request is sent to Google Gemini for analysis, or to Groq if Gemini is busy. We use Gemini’s free plan, so Google may use the text to improve its products, and people may review it. Remove names and private details first. ScopeIntel never contacts your client.</p>

      <H>Known limits</H>
      <ul className="list-disc space-y-1 pl-5"><li>It works best with requests in English about websites and software.</li><li>The checks are strict, so a clear point is sometimes marked Unclear.</li><li>It can miss a contradiction that depends on meaning and not on words.</li><li>After a change, it finds lines that used the same words, date or amount. It does not yet find effects that need reasoning, such as new screens or extra work.</li></ul>

      <H>Planned for Round 3, not built yet</H>
      <ul className="list-disc space-y-1 pl-5"><li><b>Change impact:</b> freeze an agreed version, then show what a new wish means for features, work and open questions, as points to check.</li><li><b>Several documents:</b> read PDF and Word files together and show where they disagree.</li><li><b>A link for the client:</b> the client answers and confirms on a page, so nobody has to copy and paste.</li></ul>

      <H>Who made this</H>
      <p>Team hg6962250, Gaurav Giri and Hemant Gupta, for the HackTheFuture hackathon. It was planned in Round 1 under the name BriefReady. Claude Code (Anthropic) was used for research, design, writing and programming. The analysis uses AI models as described above. Fonts: Shrikhand and Hind, under the SIL Open Font License.</p>
      <Link href="/" className="btn-main mt-8">Try it with a message</Link>
    </div>
  );
}
