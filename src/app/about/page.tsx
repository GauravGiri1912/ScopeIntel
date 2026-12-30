import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/header";
import { StatusMark } from "@/components/ui";
import { KINDS } from "@/lib/situations";

export const metadata: Metadata = { title: "How it works" };

const GATE = [
  ["Found", "The quote must be in the client’s message, word for word."],
  ["Nothing added", "No new number, date, name, tool or feature may slip in."],
  ["Firm", "A maybe, a condition or a question is not a yes."],
  ["Not vague", "“Modern” or “ASAP” is never confirmed."],
  ["No conflict", "If two parts disagree, neither is confirmed."],
];
const H = ({ id, children }: { id?: string; children: React.ReactNode }) => <h2 id={id} className="mt-14 mb-3 text-2xl font-extrabold sm:text-3xl">{children}</h2>;

export default function About() {
  return (
    <><Header />
      <main id="main" className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
        <h1 className="text-4xl leading-[1.05] font-extrabold sm:text-5xl">AI suggests. Code checks. The client decides.</h1>
        <p className="mt-5 text-lg text-soft">ScopeIntel is for freelancers and small teams who must price a project from a short, vague message. It shows what is agreed, what is not, and what will cause an argument later.</p>

        <H>The everyday test</H>
        <p>A sentence can be perfectly clear and still leave a gap. “Customers can order cakes online” says nothing about a cancelled order. So the project is tried out before it is built, on seven kinds of moments:</p>
        <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">{Object.values(KINDS).map((k) => <li key={k.label} className="border-t border-line py-3"><b>{k.label}:</b> <span className="text-soft">{k.hint}</span></li>)}</ul>
        <p className="mt-4">The seven kinds are fixed in our code. AI only fits them to the project. A second AI step then looks for the answer in the client’s words. A moment passes only if it returns a real quote and our code finds that quote in the message. After every reply, the same moments run again.</p>

        <H>From a WhatsApp chat</H>
        <p>Paste a chat or open an export, and say who your client is. Code keeps only their messages. Yours are not sent to the AI and never count as proof. A bare “ok” does not say what it agrees to, so it is listed but not used.</p>

        <H>Three labels</H>
        <ul className="space-y-3">
          <li className="flex gap-3"><StatusMark kind="confirmed" /><p><b>Confirmed.</b> The client wrote it, and code found the exact words.</p></li>
          <li className="flex gap-3"><StatusMark kind="unclear" /><p><b>Unclear.</b> The client mentioned it, but it is vague, uncertain or contradicted.</p></li>
          <li className="flex gap-3"><StatusMark kind="missing" /><p><b>Missing.</b> The message does not say it, and the project needs to know.</p></li>
        </ul>

        <H>Five checks on every AI claim</H>
        <p>The AI’s reading is never shown directly. Code can lower a label or put back the client’s own words. It can never raise a label.</p>
        <ol className="card mt-4 divide-y divide-line">{GATE.map(([t, d]) => <li key={t} className="grid gap-x-4 px-5 py-3 sm:grid-cols-[9rem_1fr]"><b>{t}</b><span>{d}</span></li>)}</ol>

        <H>Is it safe to price?</H>
        <p>There is no score, because nobody could check one. The result follows from rules. A contradiction, or an open decision about price or date, blocks a price. Anything else that is open becomes a condition in your offer.</p>

        <H>When the client answers</H>
        <p>The client opens your link and taps answers, or you paste their email. Code checks that the words are really there and that a maybe is not taken as a yes. You see what each answer changes and what else it touches. Nothing enters the brief until you accept it.</p>

        <H>After the client agrees</H>
        <p>You can send one version of the brief, with a price you type yourself. The client says yes with their name, or writes what should change. That version never changes afterwards. When the client writes again, code compares each new wish with it and shows the line it found. You decide: part of the agreed price, extra work, or not now. It is a shared note, not a signed contract.</p>

        <H id="privacy">Your data</H>
        <ul className="list-disc space-y-2 pl-5">
          <li>An account is optional. Without one, a random key in a browser cookie connects you to your projects, so clearing cookies means losing access to the online copy. With one, you open them on any device.</li>
          <li>An account holds your name, your email and a hash of your password. If you continue with Google, Google confirms that the email is yours and gives us only your name, email and an account number, never your password. We never send email, so keep the recovery code you get when you choose a password. You can delete the account with everything in it.</li>
          <li>Projects are saved in this browser and in our database. Deleting a project deletes its online copy, its link and the client’s answers.</li>
          <li>The client’s page shows the project title, your name if you give one, and the questions and guesses you chose. An agreement page shows the lines of that version and the price instead. Neither shows anything else. Anyone who has the link can open it.</li>
          <li>From a chat, your own messages and everybody’s name labels are not sent to the AI. The short answers we did not use are saved with the message before them, so you can check them.</li>
          <li>Messages are sent to Google Gemini, or to Groq when Gemini is busy. We use Gemini’s free plan, so Google may use the text to improve its products and people may review it. Remove names and private details first.</li>
          <li>ScopeIntel never contacts your client. “Share via WhatsApp” opens WhatsApp with a message that you check and send yourself. We cannot see whether it was sent or read.</li>
          <li>Your client’s phone number is saved only in this browser. Your own number appears on the client’s page only if you switch that on.</li>
        </ul>

        <H>Known limits</H>
        <ul className="list-disc space-y-2 pl-5"><li>It works best with first messages in English about websites, apps and software. Clients can answer in Hindi or Hinglish.</li><li>AI can misspell a Hindi word. You check every line first, and the client always sees the English too.</li><li>The checks are strict, so a clear point is sometimes marked unclear.</li><li>The situations are chosen by AI. Two runs on the same message can choose different ones, and a gap can be missed.</li><li>“This also touches” finds lines with the same words, date or amount. The AI adds a few guesses, marked as something to check.</li><li>A later wish is compared with the agreed version by its words. The same wish in very different words can be missed, so read the line yourself.</li><li>It reads pasted text, WhatsApp exports and plain text files, not PDF, Word, pictures or voice messages.</li></ul>

        <H>Planned for Round 3, not built yet</H>
        <ul className="list-disc space-y-2 pl-5"><li><b>Documents:</b> read PDF and Word files, with the page behind every point.</li><li><b>Work with a partner:</b> share one project with a teammate, and see who changed what.</li><li><b>Your usual terms:</b> remember how you normally handle refunds, updates and changes, and propose that first.</li></ul>

        <H>Who made this</H>
        <p>Team hg6962250, Gaurav Giri and Hemant Gupta, for the HackTheFuture hackathon. In Round 1 it was planned under the name BriefReady. AI coding tools were used for research, design, writing and programming. They are named in our submission document. Fonts: Bricolage Grotesque, Instrument Sans and Hind, under the SIL Open Font License.</p>
        <Link href="/new" className="btn-main mt-10">Test a client message</Link>
      </main></>
  );
}
