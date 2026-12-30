# Architecture

The rule behind the design: **AI suggests, code checks, the client decides.**

```mermaid
flowchart LR
  M[Client message] --> R[AI reader]
  M --> S[AI fits 7 kinds of situations]
  R --> G[Proof Gate in code]
  G --> D[17 fixed decisions]
  S --> J[AI judge finds a quote]
  J --> V[Code checks the quote]
  D --> P[Project]
  V --> P
  P --> Q[Questions chosen by the user]
  Q --> L[Client link]
  L --> A[Answers]
  A --> J
  A --> C[Cards: answer, change, new request]
  C -- user accepts --> P
  P --> B[Brief]
```

## A chat

`src/lib/chat.ts` takes a WhatsApp chat apart in the browser: exported from Android or iPhone, as .txt or .zip, or copied. The user says who the client is. Only those messages become the first message, without name labels, so a quote can never come from the user's own offer. A bare "ok" or "haan" is left out and shown next to the message it followed. When a chat is too long, the newest messages are kept and the rest is counted.

## First message

1. `POST /api/analyze` runs two AI calls side by side. The reader sorts what the message says. The other call writes situations. The screen shows each step when it has really finished.
2. The Proof Gate (`src/lib/gate.ts`) checks each claim of the reader. `src/lib/conflicts.ts` finds clashing numbers, dates and payment rules without AI.
3. `src/lib/assemble.ts` compares the result with 17 decisions fixed in `src/lib/decisions.ts`, so what counts as missing never depends on a model.
4. The judge gets every situation and must return the client's words that settle it. `src/lib/situations.ts` looks for those words in the message. A missing quote, a maybe, a question or an instruction to the tool means it stays open.
5. `src/lib/questions.ts` picks at most six questions. Three places are kept for situations.

## The client's page in Hindi

`src/lib/hindi.ts` holds the page's own words and our fixed questions in Hindi, translated by hand. Only lines written for one project go to the AI. Then:

1. Code refuses a line without Hindi letters, with a changed number or quote, with a lost or added "not", or when a question stopped being a question. If one line of a question fails, the whole question stays in English.
2. The user reads every line and can correct it. Only then is the link made.
3. The client can switch languages and sees the English under every Hindi line. The client's own words are never translated.
4. A tap is stored as the English option. Free text is stored as it was written. `lexicon.ts` and `fit.ts` know the Hindi words for doubt, "no" and "later", so "शायद" is not taken as a yes.

Without AI, our own sentences are still in Hindi, and the user is told how many points stay in English.

## Sharing through WhatsApp

`src/lib/whatsapp.ts` builds WhatsApp's official click to chat link: `https://wa.me/<number>?text=<message>`, or without a number, so that the user picks a contact. The number needs a plus sign and a country code, because a guessed country could open a stranger's chat. The message holds the two names, the project title the client sees anyway, and the link. No price, question or note.

- The user reads the message and sends it. The app claims nothing about sending, delivery or reading.
- The client's number and name stay in this browser's storage. They are not in the project, the database or a backup, and they go when the project is deleted.
- "Let the client contact me on WhatsApp" is off at first. When it is on, the user's own number becomes part of the page behind the link, and closing the link removes it from view.

- After a full day without an answer, the panel offers a reminder. It is a text with the same link, for WhatsApp or to copy. Nothing is sent by the app.

**Later, with the WhatsApp Business Platform.** Sending invitations, receiving answers and notifying the user would be possible. Read in Meta's documents on 30 December 2026:

| Needed | Why |
|---|---|
| Opt-in | A business may message only people who gave their number and agreed to hear from that business, by name |
| Approved templates | Outside the 24 hours after a person's last message, only templates that Meta has approved may be sent. A review can take up to 24 hours |
| Meta app, business portfolio, WhatsApp Business Account, number and token | Access to the Cloud API. New portfolios can reach 250 people in 24 hours |
| A public HTTPS webhook | Answers and message status arrive there. Each call has a signature to check, and can arrive twice |
| Money | Meta charges for delivered messages by category and country |

It is not built, because it would also end the rule that ScopeIntel never contacts a client.

## Each reply

1. Tapped answers from the client's page are matched by code. AI reads only free text, and it returns references and quotes, never an answer text.
2. `src/lib/reply.ts` checks every quote and builds cards. The user sees what each card changes before accepting it.
3. The judge runs **the same situations** on everything the client has written. Each run is saved, so runs can be compared.

| Rule | Reason |
|---|---|
| A settled situation opens again only when later words from the client put it in doubt, or change the words it rested on | A model that changes its mind is not a reason |
| Newer proof is never replaced by older proof | The latest answer counts |
| "We also want a page" adds a line and never replaces one | Our own live run showed that it wiped out the old list of pages |
| "A firm limit" keeps the ₹60,000 it answers | The live run lost the figure |
| Agreement counts only when the words do nothing but agree | A model read "Priya approves the work" as agreement with "You give the final approval" |
| A sentence that gives the tool instructions never becomes a card | Nobody can accept it by habit |

## After the client agrees

`src/lib/agreed.ts`, without AI:

1. A version is a frozen copy of the brief's lines, with a price the user types. It never changes. A link shows it to the client, who says yes with a name or writes what should change.
2. A version cannot be sent while an answer is not reviewed, a question link is open, or a line is in doubt because of a later answer.
3. AI reads a later message as usual. Code then compares each wish with the agreed lines: changes something agreed, agreed as not included, already extra, may be included, or not in the version. The matching line is always shown.
4. The user chooses: part of the agreed price, extra work with price and days, or not now. Extra work is listed apart until the client agrees to the next version, which starts with what is new.

The comparison looks for shared words, so it can miss the same wish in very different words. It only suggests. `src/lib/log.ts` keeps the user's own changes, and `src/lib/backup.ts` writes and checks the backup file.

## Proof Gate

| Check | Result when it fails |
|---|---|
| Found: the quote is in the message | The claim is dropped and listed |
| Nothing added: no new number, date, name, tool or feature | The client's own words replace the claim |
| Firm: not a maybe, a condition or a question | Unclear |
| Not vague: words such as "modern" or "ASAP" | Unclear |
| No conflict with another part | Both become Unclear |

## Is it safe to price?

`src/lib/readiness.ts`, without AI and without a score:

- **Not safe to price yet:** a contradiction, or an open decision about price or date.
- **You can price it, with conditions:** only smaller points or shared guesses are open.
- **Ready to build:** nothing is open.

## AI providers

| Order | Reader | Situations and judge |
|---|---|---|
| 1. Gemini | `gemini-3.5-flash-lite` | `gemini-3.1-flash-lite` |
| 2. Gemini backup | `gemini-3.1-flash-lite` | `gemini-3.5-flash-lite` |
| 3. Groq | `openai/gpt-oss-120b` | `openai/gpt-oss-20b` |

One analysis makes three calls and one reply makes one or two. The next provider is tried when one is busy, slow or gives a malformed answer twice. A refusal is final. Gemini's free plan allowed 15 calls a minute for each model on 28 December 2026, so the work is spread over two models. The Groq model writes weaker situations, so code drops technical questions and risks that are not a sentence.

Every call is kept in the project as a step: the model that answered, the ones that could not, the time, how much came back and how much the code did not accept. The Overview shows them.

## Data

| Table | Holds |
|---|---|
| `projects` | The project as one JSON document, its owner and the time of the last change |
| `shares` | One row for each client link: a hash of the token, exactly what the page shows, the status and the answers |
| `users` | Accounts: name, email, a scrypt hash of the password, a hash of the recovery code, and Google's number for the person once Google has confirmed the address |
| `sessions` | One row for each signed-in device: a hash of its token, and when it ends |
| `usage_limits` | Call counters that work across several servers |

- **Ownership.** Every query names the owner. For a guest that is the hash of a random key in an `httpOnly` cookie. For a signed-in person it is the account.
- **Accounts.** They are optional. Signing in moves the guest projects of this browser to the account. A session lasts 30 days, and a new password ends all others. No email is sent, so a lost password needs the recovery code, which works once. Signing out removes the copies kept in the browser.
- **Google.** The authorization code flow with PKCE, a state and a nonce, and only the name and email are asked for. Google must say that the address is verified. If the address already has an account that nobody confirmed, Google's word wins: the projects stay, and the old password, recovery code and sessions end. The person is told. Someone who is signed in can confirm the same address and keeps the password.
- **Client link.** 192 random bits, 30 days, one answer, one open link for each project. It carries either questions or one version to agree to, never both. The row holds a hash. The project document keeps the token, so that its owner can copy the link again.
- **Two tabs.** An older copy never overwrites a newer one.
- **History.** Replies, accepted changes with before and after, and every test run, agreed versions, late wishes and the user's own changes are part of the project document.
- **Offline.** The browser keeps a copy and sends it later. Without a database the app still works, and links are switched off with an explanation.

## Security

- Keys and database access live in server-only modules.
- Passwords are hashed with scrypt (N 32768, r 8, p 3) and a random salt. An unknown email and a wrong password get the same answer after the same work. Ten tries for one email in 10 minutes.
- Every route checks its input with Zod, limits its size, refuses requests from other websites and limits calls for each address.
- The client's page gets a copy of the chosen questions, or of one version, never the project. It is not indexed or cached, and sends no referrer.
- A content security policy is set in `next.config.ts`.
- Errors shown to users hold no provider detail. Client text is not logged.
- The models have no tools, so a hidden instruction in a message has nothing to act with.

## Decisions and reasons

| Choice | Reason |
|---|---|
| Checks in code, not in a second AI | The same input gives the same result, and it can be unit tested |
| Fixed kinds of situations | The AI cannot forget a kind of trouble, only fit it badly |
| A judge that must quote, in place of five AI builders | It found far more of the open points in our own check. See TESTING.md |
| One JSON document for each project | It is always read and saved as a whole. Links have their own table, because clients write to them |
| Accounts are optional | First use takes no sign-up, and nothing is lost when a person signs up later |
| A recovery code, not an email | No mail service, no key and no message the user did not ask for. The price is that a lost code cannot be replaced, and an address is confirmed only through Google |

## Folders

| Folder | Contents |
|---|---|
| `src/app` | Pages and API routes |
| `src/components` | Start page, client page, and the five project views in `views/` |
| `src/lib` | Checks, agreement, history, backup, situations, questions, replies, readiness, output, browser store |
| `src/lib/ai` | Prompts, providers and the pipeline |
| `src/lib/server` | Database, projects and links |
| `tests` | `unit`, `e2e` and `live` |
