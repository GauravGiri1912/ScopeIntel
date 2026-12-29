# Deployment on Vercel

1. Push this folder to a GitHub repository. Files that hold keys (`.env`, `.env.local`) and the local database are ignored by git.
2. In Vercel, choose **Add New > Project** and import the repository. If it holds a parent folder, set **Root Directory** to `briefready`.
3. Under **Storage**, add a Postgres database, for example Neon on its free plan, and connect it to the project. Check that the variable is called `DATABASE_URL`. The app creates its tables on first use.
4. Under **Environment Variables**, add `GEMINI_API_KEY` and `GROQ_API_KEY` for Production. Mark them as sensitive.
5. Keep billing off for the Gemini project to stay on the free plan. If you use a paid key, set a spend limit first, because anyone with the link can run an analysis.
6. Deploy. After changing a variable, deploy again.
7. In the project settings, check that **Deployment Protection** does not ask visitors to log in. Otherwise clients cannot open their link.

The analysis route asks for up to 180 seconds. The Vercel plan must allow that.

Without `DATABASE_URL` the app still opens. Projects then stay in the browser and client links are switched off.

## Check the public link

1. Open it in a private window, run "Bakery website" and wait for the result.
2. Make a client link and open it on a phone using mobile data. Answer it.
3. Go back to the project and read the answers. Accept one and open the brief.
4. Reload the page. Everything must still be there.
5. Run the browser tests against it, one at a time because of the call limits. The tests replace the AI, so they use no quota. The two tests that expect a server without a key will fail there:

```bash
BASE_URL=https://your-link npx playwright test --project=desktop --workers=1
```

## If something fails

| Message | Likely cause |
|---|---|
| "AI analysis is not set up on this server yet" | The key is missing or rejected, or the app was not redeployed |
| "The AI service is busy" | The free limit of every provider was reached. See your limits at https://aistudio.google.com/rate-limit |
| "The AI took too long to answer" | The Vercel plan stops the function early, or the provider is slow |
| "Saved in this browser only" | `DATABASE_URL` is missing |
| "Saving is not available right now" | The database address is wrong, or the database is asleep or full |
