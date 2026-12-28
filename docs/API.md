# API

All three routes accept JSON by `POST`, only from the app's own website. There is no public API key.

## `POST /api/analyze`

```json
{ "request": "We need a modern website for our bakery..." }
```

`request`: 12 to 20,000 characters. Returns `{ "brief": Brief }`. The full shape is `BriefSchema` in `src/lib/schema.ts`. Limit: 15 calls in 10 minutes per address.

## `POST /api/blindspots`

```json
{ "request": "We need a modern website for our bakery...", "open": ["revisions", "hosting"] }
```

`open`: decision ids from `src/lib/decisions.ts`. Limit: 20 calls in 10 minutes per address.

```json
{ "blindSpots": [{
  "decision": "revisions",
  "kind": "shared",
  "votes": [{ "builder": "...", "option": "2" }],
  "assumption": "Two rounds of changes are included.",
  "include": true
}] }
```

`kind` is `shared` when all builders match and `split` when they differ.

## `POST /api/reply`

```json
{
  "reply": "Priya will approve everything. The opening has moved to 28 March.",
  "message": "The message that was sent to the client",
  "open": [{ "ref": "P1", "text": "Who approves the work. ...", "assumption": "" }],
  "settled": [{ "ref": "K1", "text": "Deadline: before our opening on 14 March", "assumption": "" }]
}
```

Limit: 15 calls in 10 minutes per address. Returns references and quotes only:

```json
{ "reading": {
  "answers": [{ "ref": "P1", "quote": "Priya will approve everything.", "settles": true, "agrees": false, "side": "none" }],
  "changes": [{ "ref": "K1", "quote": "The opening has moved to 28 March." }],
  "additions": []
} }
```

This is an **unchecked** reading. `checkReply` in `src/lib/reply.ts` runs in the browser against the current brief and decides what may be shown. The original request is not sent again.

## Errors

```json
{ "error": { "code": "timeout", "message": "Text that is safe to show" } }
```

| Status | Code | Meaning |
|---|---|---|
| 400 | `bad_request` | Empty, too long or unreadable request |
| 403 | `forbidden` | Sent from another website |
| 413 | `too_long` | Body too large |
| 422 | `refused` | The AI declined the text |
| 429 | `too_many`, `rate_limited` | Our limit, or the provider's |
| 502 | `invalid_output` | The AI's answer failed validation twice |
| 503 | `not_configured`, `unavailable` | No working key, or the provider is down |
| 504 | `timeout` | The AI took too long |
