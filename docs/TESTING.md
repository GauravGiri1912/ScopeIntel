# Testing

Unit tests, browser tests, types, lint and build: 31 December 2026. Real AI tests: 29 December 2026. All on one Windows 11 computer. The public link was checked on 31 December 2026.

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 318 of 318 passed |
| Browser tests (`npm run test:e2e`) | 72 of 72 passed: 36 workflows on desktop and phone sizes in Chromium |
| Real AI, first messages | 6 of 6 passed |
| Real AI, client replies | 6 of 6 passed |
| Real AI, 40 labelled questions | 21 of 21 open questions stayed open, 19 of 19 answered questions were settled |
| Types, lint, production build | No errors |
| `npm audit --omit=dev` | 0 known vulnerabilities |

One WhatsApp chat was also read by the real AI on 30 December: the client's ₹50,000 reached the brief, the designer's ₹60,000 and five pages did not. That is one run, not a measurement.

One whole round in Hindi was also done with the real AI on 30 December, with invented answers. A new date, a new wish and an uncertain "शायद" in Hindi were each recognised. In a second round the backup AI filed the moved opening ("20 मार्च") as a new wish. Code now recognises dates and money in Hindi and marks it as a change, with a test. In an earlier translation of the questions the AI misspelled two words, which is why the user now checks the Hindi before the link is made.

Browser tests use a real server, a real local database and real client links. Only the AI's answers are recorded, from a live run on 29 December. The server runs without a key, which tests the "AI is not available" path for real.

Three of the desktop workflows also passed with the app connected through the normal Postgres driver to a PGlite server. On 31 December the whole workflow ran once on the public link, with real AI and a hosted Postgres: test a message, make an account, send a link, answer it at phone size, test again, open it on a second device, delete the account.

## The 40 labelled questions

`tests/live/judge.test.ts` asks the judge used by the app, with the code that checks its quotes, five questions about each of eight short client messages. For each question the label says whether the message answers it.

| | Result |
|---|---|
| Open question, left open | 21 of 21 |
| Open question, wrongly settled (a missed gap) | 0 |
| Answered question, settled | 19 of 19 |
| Answered question, asked again (a false alarm) | 0 |
| Quotes that are in the message word for word | All. Code refuses the others |

We also read the 19 answers and found none that contradicts its label. How to read this:

- The set is small. Our team wrote the messages and the labels with AI help. They are not real client messages.
- It is one run. An earlier version of the judge found 20 of 21 open questions in one run and 21 of 21 in another.
- It measures the judge. It does not measure how good the situations are, or whether answers help a freelancer. Only real users can show that.

In the same earlier check, five separate AI plans disagreed on 5 of the 21 open questions. That is why the judge replaced the five AI builders.

## Mistakes found by reading a finished brief

The first complete live run passed every step, but the brief was wrong in five places. Each fix has a unit test, except the two marked with a star.

| Mistake | Now |
|---|---|
| "We also want a page" replaced the old list of pages | It adds a line |
| "A firm limit" replaced ₹60,000 | The figure stays in the answer |
| A situation stayed settled after its date changed | It opens again |
| "Private data" blocked the price, based on the words "order cakes online" | Technical points need words about them |
| Necessary work was listed as "not included"* | It is listed as work the client did not mention |
| A scene written by the backup AI had no link to the project* | The instructions changed. This can still happen |

## Mistakes found by checking our own app

On 30 December we went through a fresh copy of the project looking for ways to get a wrong brief. Each fix has a test.

| Mistake | Now |
|---|---|
| A change nobody had read was missing from the verdict and the brief | It blocks the verdict, and the brief says what is not reviewed |
| Situations entered the brief before the user accepted them | They wait like every other answer |
| Many evasive answers, such as "let me ask my partner", counted as clear | Putting it off, or a bare yes to an open question, settles nothing |
| "No, change it" without a reason was lost | It arrives as a no, and the guess is not assumed any more |
| The brief showed 20 March and "launch before 14 March" together | The line is marked, and must be checked before the client can agree |
| A later wish joined "What is included" | It is compared with the agreed version, and the user decides |
| "The budget is ₹60,000" was confirmed although the client wrote "around ₹60,000" | A claim that drops the client's "around" stays unclear |

## Cases covered

| Case | Where |
|---|---|
| Whole loop: link, client answers, same test again, accept, brief, download | Browser |
| Ownership, links that are closed, answered or expired, call limits | Unit, browser |
| Accounts: guest work comes along, another device, two people on one computer, a session that ended elsewhere, recovery code, deletion, slowed guessing | Unit, browser |
| Google sign-in with a pretend Google: new account, confirming a typed address, another address, an unverified address, cancelled, a forged way back | Unit, browser |
| Every line of the check table on the start page is what the code really does | Unit |
| Data returns from the database after the browser copy is deleted | Browser |
| Simple, long, vague, contradictory and technical requests | Unit, real AI |
| An answer about something else does not settle the question | Unit, browser |
| Sample project without AI, demo video, tips, search and duplicate | Browser |
| Conditions for the offer, before and after | Unit, browser |
| An unread answer or change never reaches the brief or the verdict | Unit, browser |
| "Let me ask my partner" settles nothing, and a no without a reason is heard | Unit, browser |
| Agreement: link, yes with a name, no with a note, closed link, recorded by hand | Unit, browser |
| A late wish as extra work, as part of the price, or not now | Unit, browser |
| Nobody can agree to a line that a later answer put in doubt | Unit, browser |
| History of own changes, and a backup opened in another browser | Unit, browser |
| WhatsApp chats: five formats, zip export, system lines, long chats, own words never sent | Unit, browser |
| WhatsApp sharing: number check, exact text after encoding, link with and without a number, own number only by choice | Unit, browser |
| Hindi: refused translations, corrections by the user, tapped and written answers, dates, money, doubt and "no", no AI | Unit, browser |
| A reminder after a full day, with the same link | Unit, browser |
| The record of AI steps, and what the code refused | Unit, browser |
| Hidden instructions in messages and replies | Unit, real AI |
| Replies: numbered, changed mind, unsure, two sides, Hinglish | Unit, real AI |
| Empty request, broken AI answer, no AI at all | Unit, browser |
| Accessibility (axe) and sideways scroll on every page | Browser |

## Not tested yet

- Real freelancers and clients
- The full browser suite and many users at once on the public deployment
- Groq as the only provider
- Sign-in with the real Google. The tests use a stand-in that checks the same things
- Sending a real WhatsApp message. The tests stop at the wa.me address, and WhatsApp's own server was asked once with example data: it accepted both forms and kept the text
- Hindi with people who use it every day. Our Hindi sentences were not checked by a professional translator
- Real phones, Safari and Firefox
- Screen readers, beyond the automatic checks
