# API

All routes work only from the app's own website. There is no public API key. Limits are for one address in 10 minutes.

| Route | Purpose | Limit |
|---|---|---|
| `POST /api/analyze` | Reads and tests a first message | 15 |
| `POST /api/check` | Runs the situations again on everything the client wrote | 40 |
| `POST /api/reply` | Says which quote in a reply belongs to which point | 15 |
| `POST /api/translate` | Hindi for lines of the client's page. The browser keeps only the lines that pass `src/lib/hindi.ts` | 15 |
| `GET /api/projects` | The projects of this person or browser, and who is signed in | |
| `PUT /api/projects/:id` | Saves a project | 600 |
| `DELETE /api/projects/:id` | Deletes a project, its links and the client's answers | 100 |
| `POST /api/projects/:id/share` | Makes a client link with questions, or with one version to agree to, and optionally a `contact` number and Hindi lines (`hi`). Closes the old link | 40 |
| `GET /api/projects/:id/share?share=:id` | Status and answers of a link | |
| `DELETE /api/projects/:id/share` | Closes a link | 40 |
| `GET /api/account` | Who is signed in, or null | |
| `POST /api/account` | Makes an account and signs in. Returns the recovery code once | 20 |
| `PATCH /api/account` | New password. Signs out the other devices | 20, shared with the next |
| `DELETE /api/account` | Deletes the account with its projects, links and answers. Needs the password | 20 |
| `POST /api/account/session` | Signs in | 40 |
| `DELETE /api/account/session` | Signs out | 100 |
| `POST /api/account/reset` | New password with the recovery code. Returns a new code | 20 |
| `GET /api/account/google` | Sends the browser to Google, if both Google keys are set | 40 |
| `GET /api/account/google/callback` | The way back from Google. Signs in, or confirms the address of the signed-in person | 40 |
| `POST /api/client/:token` | Takes the client's answers, or their yes or no to a version, once | 30 |

## `POST /api/analyze`

`{ "request": "We need a website..." }`, 12 to 20,000 characters. The answer is one JSON object on each line, sent when a step has finished:

```
{"type":"read","asked":7,"confirmed":4,"dropped":4,"conflicts":0}
{"type":"imagined","scenes":["A specific cake is no longer available today."]}
{"type":"tested","settled":1,"open":5}
{"type":"done","brief":{ }}
```

`{"type":"skipped","step":"tested"}` means that the AI could not finish this step. `{"type":"error"}` ends the stream. The shape of `brief` is `BriefSchema` in `src/lib/schema.ts`.

## `POST /api/check` and `POST /api/reply`

Both return an **unchecked** AI reading, and `call`: the model that answered, the ones that could not and the time. `situations.ts` and `reply.ts` check every quote before anything is shown.

## Ownership

Project routes use the `httpOnly` cookie `scopeintel_session` of a signed-in person, or `scopeintel_owner` of a guest. A project of somebody else looks the same as one that does not exist.

Signing in, changing or resetting a password and deleting an account are also limited to 10 tries for one email in 10 minutes.

## Errors

`{ "error": { "code": "timeout", "message": "Text that is safe to show" } }`

| Status | Code | Meaning |
|---|---|---|
| 400 | `bad_request` | Empty, too long or unreadable request |
| 401 | `wrong`, `signed_out` | Wrong email, password or code, or not signed in |
| 403 | `forbidden`, `wrong_password` | Sent from another website, or not your current password |
| 404 | `not_found`, `forbidden` | No such project for this person or browser |
| 409 | `stale`, `answered`, `taken` | A newer copy is already saved, the link was already answered, or the email has an account |
| 410 | `gone` | The client link is closed or has expired |
| 413 | `too_long` | Body too large |
| 422 | `refused` | The AI declined the text |
| 429 | `too_many`, `rate_limited` | Our limit, or the provider's |
| 501 | `no_database` | This copy of the app has no database |
| 502 | `invalid_output` | The AI's answer failed validation twice |
| 503 | `not_configured`, `unavailable`, `database` | No working key, provider or database |
| 504 | `timeout` | The AI took too long |
