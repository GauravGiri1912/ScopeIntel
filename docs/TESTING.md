# Testing

Results from 28 December 2026 on one Windows 11 computer. The public link was not yet deployed.

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 47 of 47 passed |
| Browser tests (`npm run test:e2e`) | 14 of 14 passed: 7 workflows on desktop and phone sizes in Chromium |
| Real AI (`npm run test:live`) | 6 of 6 requests passed, in each of three runs |
| Types, lint, production build | No errors |
| `npm audit --omit=dev` | 0 known vulnerabilities |

The real AI runs used Claude through the local `claude-cli` provider, not an API key. In the latest run, with six requests and the browser tests running at the same time, analysis took 18 to 33 seconds and the blind-spot check 7 to 21 seconds.

Browser tests use answers recorded from real AI runs, so they are repeatable and free. They run without a key, which tests the "AI is not available" path for real.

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
- Gemini
- The public deployment
- Real phones, Safari and Firefox
- Screen readers, beyond the automatic checks
- Real freelancers and clients
