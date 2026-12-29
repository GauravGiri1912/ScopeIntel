# Testing

Unit tests, browser tests, types, lint and build: 30 December 2026. Real AI tests: 29 December 2026. All on one Windows 11 computer. The public link was not yet deployed.

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 162 of 162 passed |
| Browser tests (`npm run test:e2e`) | 30 of 30 passed: 15 workflows on desktop and phone sizes in Chromium |
| Real AI, first messages | 6 of 6 passed |
| Real AI, client replies | 6 of 6 passed |
| Real AI, 40 labelled questions | 21 of 21 open questions stayed open, 19 of 19 answered questions were settled |
| Types, lint, production build | No errors |
| `npm audit --omit=dev` | 0 known vulnerabilities |

Browser tests use a real server, a real local database and real client links. Only the AI's answers are recorded, from a live run on 29 December. The server runs without a key, which tests the "AI is not available" path for real.

Three of the desktop workflows also passed with the app connected through the normal Postgres driver to a PGlite server. A hosted Postgres was not tested yet.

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

## Cases covered

| Case | Where |
|---|---|
| Whole loop: link, client answers, same test again, accept, brief, download | Browser |
| Ownership, links that are closed, answered or expired, call limits | Unit, browser |
| Data returns from the database after the browser copy is deleted | Browser |
| Simple, long, vague, contradictory and technical requests | Unit, real AI |
| An answer about something else does not settle the question | Unit, browser |
| Sample project without AI, demo video, tips, search and duplicate | Browser |
| Conditions for the offer, before and after | Unit, browser |
| Hidden instructions in messages and replies | Unit, real AI |
| Replies: numbered, changed mind, unsure, two sides, Hinglish | Unit, real AI |
| Empty request, broken AI answer, no AI at all | Unit, browser |
| Accessibility (axe) and sideways scroll on every page | Browser |

## Not tested yet

- Real freelancers and clients
- The public deployment and a hosted Postgres
- Groq as the only provider
- Real phones, Safari and Firefox
- Screen readers, beyond the automatic checks
