# Testing

Results from 28 December 2026 on one Windows 11 computer. The public link was not yet deployed.

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 53 of 53 passed |
| Browser tests (`npm run test:e2e`) | 14 of 14 passed: 7 workflows on desktop and phone sizes in Chromium |
| Real AI, Gemini free plan (`npm run test:live`) | 6 of 6 requests passed in the final run |
| Real AI, Claude | 6 of 6 requests passed, in each of three earlier runs |
| Types, lint, production build | No errors |
| `npm audit --omit=dev` | 0 known vulnerabilities |

In the final Gemini run, analysis took 11 to 24 seconds and the blind-spot check 2 to 15 seconds. Two earlier Gemini runs each passed 5 of 6: the long shop request returned too few separate points. We improved the instructions and did not change the test. That request then went from 9 points to 20. In some runs Gemini was busy, and its backup model answered instead.

The Claude runs used the local `claude-cli` provider, not an API key.

Browser tests use answers recorded from real AI runs, so they are repeatable and free. They run without a key, which tests the "AI is not available" path for real.

Browser tests passed 14 of 14 in the last three runs, from a clean clone. Several earlier runs that day failed 1 to 5 tests because the first page loads stalled for 10 seconds or more. We could not find the cause. Outside the test runner, the server opened a brief page in under 1 second and a browser showed the finished brief in 1 to 2 seconds. The time limits are now longer. No check was removed.

## Cases covered

| Case | Where |
|---|---|
| Simple website | Unit, browser, real AI |
| Long online shop request | Unit (Basic mode), real AI |
| One vague line | Unit, real AI |
| Contradictions | Unit, browser, real AI |
| Missing deadline and budget | Real AI |
| Technical limits | Real AI |
| Empty request | Unit, browser |
| Malformed AI answer | Unit, browser |
| Hidden instructions in the message | Unit, real AI |
| Editing, undo, copy, saved drafts | Browser |
| Accessibility (axe, WCAG A and AA rules) and sideways scroll | Browser |

## Not tested yet

- The Claude API with a real key
- Groq with a real key
- The public deployment
- Real phones, Safari and Firefox
- Screen readers, beyond the automatic checks
- Real freelancers and clients
