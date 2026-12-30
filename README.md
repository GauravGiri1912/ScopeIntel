# ScopeIntel

**Try the project before you build it.** Live: https://scope-intel.vercel.app

A freelancer gets a message: "Customers should be able to order cakes online." It is clear, so they send a price. A month after launch a customer cancels the night before, and nobody ever decided who pays for the cake.

ScopeIntel walks through moments like that before work starts. It finds what the client's message does not decide, gets the answers from the client on one simple page, runs the same test again, and writes a brief you can price.

Built by team hg6962250 for the HackTheFuture hackathon (Agentic AI Engineer · Full Stack). It was planned in Round 1 under the name BriefReady.

![Project overview: whether it is safe to price, the next step, and everyday situations tested after each reply](docs/screenshot-overview.png)

## How it works

1. **Paste the client's message, or a whole WhatsApp chat.** From a chat, only the client's words count. AI reads them. Every point needs an exact quote, and code checks the quote.
2. **The project is tested.** AI fits seven fixed kinds of everyday trouble to this project. A second AI step looks for the answer in the client's words. No real quote, no pass.
3. **The client answers.** You choose the questions and send one link, for example with "Share via WhatsApp", which opens WhatsApp with a message you check and send yourself. The client taps answers on a phone, without an account, and in Hindi if you switch that on. A reminder is ready when no answer comes. You can also paste an email.
4. **The same test runs again.** You see what is settled, what opened up again, and what else a change touches. Nothing enters the brief until you accept it.
5. **You get a brief.** What is included, what is not, what costs extra, agreed behaviour, decisions and open points, ready to print or save as PDF, plus the conditions to paste under your price.
6. **The client agrees to one version.** You type the price and send a link. They say yes with their name, or write what should change. When they ask for more later, code compares it with that version, and you decide: part of the price, extra work, or not now.

**In a hurry?** The start page has four steps for judges, about three minutes. "Open a sample project" needs no AI, no typing and no account. It is a real AI run, recorded and labelled as such. "Watch the demo" shows the whole flow in about two and a half minutes.

![The client's page on a phone](docs/screenshot-client.png)

## What is worth a closer look

- **AI suggests, code checks, the client decides.** Code can lower a label or restore the client's words. It can never raise a label.
- **Your own words never prove anything.** In a chat, "5 pages, ok?" followed by "Haan" is not an agreement about pages. Code takes the chat apart, keeps only what the client wrote, and shows the short answers it did not use.
- **You can see what the AI did.** Each project lists its AI calls: which model answered, which one was busy, how much came back and how much our code refused.
- **The client can answer in Hindi.** AI translates only the lines that belong to this project. Code refuses a line with a changed number, quote or "not", you check every line before the link is made, and the client always sees the English too. A tapped Hindi answer is stored as the English option it stands for, so a translation cannot change it.
- **No made-up score.** "Not safe to price yet" follows from rules anyone can read in `src/lib/readiness.ts`.
- **Every line remembers why it is true.** If the opening moves from 14 March to 20 March, everything that rested on the old date is reopened, including settled situations.
- **Guesses are said out loud.** Two rounds of changes, who approves, who pays for hosting: the usual silent assumptions are shown to the client as something to correct.
- **Before and after.** The same situations are counted before and after the client answers, so you can see what asking changed.
- **Extra work never slips in.** A wish that comes after the agreement is listed apart, with your price and days. The agreed version itself never changes.
- **It says who decided what, and when.** Accepted answers, your own edits and late wishes are all in one history.
- **No account needed, and one if you want it.** Try everything first. When you sign up, the work from this browser comes along and opens on your other devices.
- **It keeps working when AI does not.** Tapped answers are matched by code, and Basic mode needs no AI at all.

## Run it

Needs Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local   # then add GEMINI_API_KEY, and GROQ_API_KEY as a backup
npm run dev                  # http://localhost:3000
```

No database has to be installed. On your computer the app runs a small Postgres inside `.data/db`. A deployed copy needs `DATABASE_URL`. All variables are explained in [.env.example](.env.example), and keys are read only on the server.

## Test it

```bash
npm test                              # logic, database and permissions. No key needed
npm run build && npm run test:e2e     # whole workflow in a browser, desktop and phone
npm run test:live                     # real AI: requests, replies and 40 labelled questions
npm run lint && npm run typecheck
```

The first browser run needs `npx playwright install chromium`. Results, the small evaluation and its limits are in [docs/TESTING.md](docs/TESTING.md).

## Stack

| Part | Choice | Why |
|---|---|---|
| App and API | Next.js 16, React 19, TypeScript | One project for the interface and the server that holds the keys |
| Database | Postgres (PGlite on your computer) | Projects, client links and limits survive a restart |
| Styling | Tailwind CSS 4, own components | Yellow always means the client's exact words |
| Validation | Zod | The same schema shapes the AI's answer and checks it |
| AI | Gemini, a second Gemini model, then Groq | A busy provider is replaced without touching the checks |
| Tests | Vitest, Playwright, axe | Logic, workflow and accessibility |

More: [architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [deployment](docs/DEPLOYMENT.md) · [testing](docs/TESTING.md)

## What changed since Round 1

| Round 1 plan | Now |
|---|---|
| Confirmed, Unclear, Missing, each with proof | Kept |
| Read-Back message to the client | Kept, and it is now also a page the client can answer |
| Blind-Spot Check: five AI builders compare plans | Replaced by the everyday test. In our own check on 29 December, disagreement between five AI plans found 5 of 21 open points. One judge that must quote the client found 20 or 21 of 21 |
| Drafts only in the browser | Replaced by a database, because a client link needs one |

## Known limits

- It works best with first messages in English about websites, apps and software. Answers can be in Hindi or Hinglish.
- Hindi is the only second language, and the agreement page is in English. AI can misspell a Hindi word, and only a person can see that.
- AI chooses the situations. Two runs on the same message can pick different ones, and a gap can be missed.
- The checks are strict, so a clear point is sometimes marked unclear.
- It reads pasted text, WhatsApp exports (.txt or .zip) and plain text files, not PDF, Word, pictures or voice messages.
- An account is optional. Without one, a cookie ties projects to one browser. ScopeIntel sends no email, so an address is confirmed only by continuing with Google. An address typed with a password is marked "not confirmed", and a lost password can be reset only with the recovery code shown at sign-up.
- An agreement is a shared note with a name and a date, not a legal signature. Nobody checks who typed the name.
- A late wish is compared with the agreed version by its words. The same wish in very different words can be missed, so the user always decides.
- "Share via WhatsApp" opens WhatsApp with the message typed. The app cannot know whether it was sent, delivered or read, or whether a number uses WhatsApp.
- Links made on your own computer (localhost) open only there. A client needs a deployed copy.
- Anyone who has a client link can answer it, once.
- Free AI plans allow few requests a minute, so many users at once will see "busy". Basic mode still works.
- Google allows the free Gemini plan only for apps whose users are outside the EEA, Switzerland and the UK.
- We have not tested it with real freelancers and clients yet.

## Planned for Round 3, not built yet

1. **Documents.** Read PDF and Word files, with the page behind every point.
2. **Work with a partner.** Share one project with a teammate, and see who changed what.
3. **Your usual terms.** Remember how a freelancer normally handles refunds, updates and changes, and propose that first.

## Privacy

Messages go to our server and then to Google Gemini, or to Groq if Gemini is busy. On Gemini's free plan, Google may use the text to improve its products, and people may review it. Projects are stored in our database until you delete them. An account holds your name, your email and a scrypt hash of your password, and you can delete it with everything in it. The client's page shows only the title, your name and the questions and guesses you chose, or the version and price you ask them to agree to. A backup file holds your clients' messages, so keep it safe. ScopeIntel never contacts a client. A client's phone number is saved only in your browser, and your own number appears on the client's page only if you switch that on.

## Team and disclosure

Team **hg6962250**: Gaurav Giri and Hemant Gupta.

- **AI tools:** AI coding tools were used for research, design, programming, tests and documentation. They are named in the submission document. The team is responsible for the result. The app itself calls Google Gemini, or Groq as a backup.
- **Made before Round 2:** the idea, research and plan come from Round 1. The application code was written in Round 2.
- **Fonts:** Bricolage Grotesque, Instrument Sans and Hind, SIL Open Font License.
