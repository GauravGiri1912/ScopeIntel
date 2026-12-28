# BriefReady

**Find what the client forgot to say, and what you forgot to ask.**

BriefReady turns one incomplete client message into an editable project brief. It confirms only what the client really wrote, shows what is unclear or missing, and prepares one clear message to send back.

It is for freelancers and small agencies who have to reply to a vague request today. Built by team hg6962250 for the HackTheFuture hackathon (Agentic AI Engineer · Full Stack).

![The review screen: the client's message with marked quotes on the left, the checked brief on the right](docs/screenshot-review.png)

## What is different

**The Proof Gate.** The AI only suggests. Ordinary code then checks every claim against the client's exact words. A claim must have a real quote, add nothing new, be firm, not be vague, and not conflict with the rest of the message. Code can lower a label, never raise it.

**The Blind-Spot Check.** Five AI builders with different jobs plan the project separately, and code compares their guesses:

- They differ: it is a real choice, so ask the client.
- They all match: it is a hidden assumption, so say it out loud. It stays "to be confirmed" until the client answers.

In our own test on 26 December 2026, all 140 AI-made plans assumed two rounds of changes. None of the seven requests mentioned any.

## Features

| Feature | What it does |
|---|---|
| Original request | Kept exactly as pasted, with the proof marked in the text |
| Requirements | Confirmed or Unclear, each with category and quote |
| Vague wording | The phrase, what it could mean, why it matters, what to ask |
| Contradictions | Both quotes side by side |
| Key decisions | 17 fixed decisions, marked settled, unclear, missing or not needed |
| Deliverables | Checklist with category and priority. Requested and suggested items stay separate |
| Client questions | Ranked, with a reason and the related item |
| Client message | At most five questions, plus the assumptions to correct. You edit it and send it yourself |
| Editing and output | Every section can be edited and copied. Undo, download and print |
| Drafts | Saved in the browser. No accounts, no database |
| Basic mode | Rules only, runs in the browser, for when the AI is not available |

## Run it

Needs Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local   # then add GEMINI_API_KEY
npm run dev                  # http://localhost:3000
```

Without a key the app still opens, explains the problem and offers Basic mode.

| Variable | Needed | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Yes, or one of the next two | Main provider. Works on the free plan |
| `GROQ_API_KEY` | Recommended | Backup when Gemini is busy. Not yet tested with a real key |
| `ANTHROPIC_API_KEY` | No | Claude, used instead of Gemini when set. Not yet tested with a real key |
| `AI_PROVIDER` | No | `gemini`, `groq`, `anthropic`, or `claude-cli` for local development |
| `AI_READER_MODEL`, `AI_BUILDER_MODEL` | No | Change the Gemini or Claude models. Gemini defaults: `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` |
| `GROQ_READER_MODEL`, `GROQ_BUILDER_MODEL` | No | Change the Groq models. Defaults: `openai/gpt-oss-120b` and `openai/gpt-oss-20b` |

Keys are read only on the server.

## Test it

```bash
npm test                              # unit tests, no key needed
npm run build && npm run test:e2e     # browser tests, desktop and phone
npm run test:live                     # six requests with real AI
npm run lint && npm run typecheck
```

The first browser run needs `npx playwright install chromium`. Results and gaps are in [docs/TESTING.md](docs/TESTING.md).

## Stack

| Part | Choice | Why |
|---|---|---|
| App and API | Next.js 16, React 19, TypeScript | One project for the interface and the server that holds the key |
| Styling | Tailwind CSS 4 and a few components of our own | Small, and matches our Round 1 design. We did not need a component library |
| Validation | Zod | The same schema shapes the AI's answer and checks it |
| AI | Gemini, with a second Gemini model and Groq as backups. Claude is optional | One interface, so a busy provider can be replaced without touching the checks |
| Storage | Browser local storage | Client messages are private, and no login is needed |
| Tests | Vitest, Playwright, axe | Logic, whole workflow and accessibility |

More: [architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [deployment](docs/DEPLOYMENT.md) · [testing](docs/TESTING.md)

## Known limits

- Works best with English requests about websites and software.
- The checks are strict, so a clear point is sometimes marked Unclear.
- It can miss a contradiction that depends on meaning and not on words.
- "Confirmed" means the client wrote it. It is not a contract.
- The builders are AI, not real freelancers. A blind spot is something to check, not a fact.
- Drafts exist only in the browser where they were made.
- Free AI plans allow few requests a minute, so many users at once will see "busy". Basic mode still works.
- Google allows the free Gemini plan only for apps whose users are outside the EEA, Switzerland and the UK.

## Planned for Round 3, not built yet

1. **Scope change detection.** Compare a new client message with the agreed brief and show what was added, changed or contradicted, with quotes from both.
2. **Several documents.** Read PDF and Word files together with the message, with a source for every point, and show where they disagree.
3. **Client answers.** Share the questions, collect replies, and update the brief with a history of what changed.

## Privacy

The message goes to our server and then to Google Gemini, or to Groq if Gemini is busy. On Gemini's free plan, Google may use the text to improve its products, and people may review it. We do not store it or write it to logs. Remove names and private details first. BriefReady never contacts a client.

## Team and disclosure

Team **hg6962250**: Gaurav Giri and Hemant Gupta.

- **AI tools:** Claude Code (Anthropic) was used for research, design, programming, tests and documentation. The team is responsible for the result. The app itself calls Google Gemini, or Groq as a backup.
- **Made before Round 2:** the idea, research, visual style and builder characters come from our Round 1 plan. The application code was written in Round 2.
- **Fonts:** Shrikhand and Hind, SIL Open Font License.
