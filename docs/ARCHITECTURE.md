# Architecture

The rule behind the design: **AI suggests, code decides, the client confirms.**

```mermaid
flowchart LR
  M[Client message] --> R[AI reader]
  R --> Z[Zod check]
  Z --> G[Proof Gate]
  G --> D[Fixed list of decisions]
  D --> B[Editable brief]
  D -- open decisions --> F[Five AI builders]
  F --> C[Compare in code]
  C -- all match --> A[Assumption to confirm]
  C -- differ --> Q[Question to ask]
  A --> B
  Q --> B
  B --> T[Client message from a template]
```

## Steps

1. `POST /api/analyze` sends the message to the reader model, which must answer in a fixed JSON shape. A malformed answer is retried once with the reason. A second failure becomes an error, never a brief.
2. The Proof Gate (`src/lib/gate.ts`) checks each claim. `src/lib/conflicts.ts` also looks for conflicting numbers, dates and payment rules without AI.
3. `src/lib/assemble.ts` builds the brief and compares it with 17 decisions fixed in `src/lib/decisions.ts`. What counts as missing never depends on what a model thinks of.
4. The brief is shown. The browser then calls `POST /api/blindspots` with the open decisions, so the user can read while the builders work.
5. Five builders answer separately and in parallel. At least four must reply. `src/lib/blindspots.ts` compares the answers.
6. `src/lib/output.ts` writes the client message and the copied text from templates. No new AI text enters after the checks.

## When the client replies

```mermaid
flowchart LR
  P[Client reply] --> R[AI points: this quote, that question]
  R --> K[Code checks each quote]
  K --> C[Cards: answer, change, new request]
  C --> E[Preview: what else this affects]
  E -- user accepts --> B[Brief and history]
  B --> N[Next message to the client]
```

`src/lib/reply.ts` holds all of it, as plain functions without AI:

| Rule | Reason |
|---|---|
| The AI returns references and quotes, never an answer text | A model cannot reword what the client decided |
| Agreement counts only when the words do nothing but agree | In our first test, the model read "Priya approves the work" as agreement with "You personally give the final approval" |
| For a contradiction, the words must not point to the other side | The wrong side would delete a real requirement |
| A maybe puts a confirmed line in doubt and never replaces it | An uncertain change is not a change |
| A sentence that gives the tool instructions never becomes a card | Nobody can accept it by habit |
| Code also looks for clashes the AI missed: dates, budgets, yes against no | The same rules already find contradictions in the first message |

Each requirement, decision and deliverable keeps the exact words it rests on. When those words change, code finds the other lines that rest on the same words, or repeat the same date or amount, and lowers them. It never rewrites them by guess. The preview shows this before the user accepts.

## AI providers

One analysis makes one reader call and five builder calls. Providers are tried in this order:

| Order | Reader | Builders |
|---|---|---|
| 1. Gemini | `gemini-3.5-flash-lite` | `gemini-3.1-flash-lite` |
| 2. Gemini backup | `gemini-3.1-flash-lite` | `gemini-3.5-flash-lite` |
| 3. Groq | `openai/gpt-oss-120b` | `openai/gpt-oss-20b` |

The next one is tried when a provider is busy, slow, or gives a malformed answer twice. A refusal is final. Gemini's free plan allowed 15 calls a minute for each model on 28 December 2026, so the work is spread over two models. Larger Flash models took 18 seconds or more for one word that day. If `ANTHROPIC_API_KEY` is set, Claude replaces both Gemini steps.

## Proof Gate

| Check | Result when it fails |
|---|---|
| Found: the quote is in the message | The claim is dropped and listed as caught |
| Nothing added: no new number, date, name, tool or feature | The client's own words replace the claim |
| Firm: not a maybe, a condition or a question | Unclear |
| Not vague: words such as "modern" or "ASAP" | Unclear |
| No conflict with another part | Both become Unclear |

Text that tries to give the tool instructions is never confirmed.

## Decisions and reasons

| Choice | Reason |
|---|---|
| Checks in code, not a second AI | The same input gives the same result, and it can be unit tested |
| Fixed decision list | Our Round 1 test showed that comparing AI plans alone missed half of the gaps |
| Deadline, budget and features are always asked | Only the client can answer them, so matching guesses prove nothing |
| At most five questions in the message | A busy client is more likely to answer a short message |
| Browser storage | Client messages are private, and accounts would slow down first use |
| Basic mode | The app stays useful during an AI failure, and says clearly that it is limited |
| No shadcn/ui | It was not in our Round 1 stack, and the app needs only a few small components |

## Security

- Keys stay in server-only modules.
- Input is limited to 20,000 characters and validated on the server.
- Requests from other websites are refused. Use is limited per address.
- Errors shown to users contain no provider detail. Client text is not logged.
- The models have no tools, so a hidden instruction in a message has nothing to act with.
- `claude-cli` is a development shortcut and is refused on Vercel.

## Folders

| Folder | Contents |
|---|---|
| `src/app` | Pages and the three API routes |
| `src/components` | Request form, workspace, client reply, blind spots, source view |
| `src/lib` | Checks, decisions, brief, replies, output, storage |
| `src/lib/ai` | Prompts, providers and the pipeline |
| `tests` | `unit`, `e2e` and `live` |
