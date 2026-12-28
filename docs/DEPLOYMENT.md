# Deployment on Vercel

1. Push this folder to a GitHub repository. `.env.local` is ignored by git, so keys are not uploaded.
2. In Vercel, choose **Add New > Project** and import the repository. If the repository holds a parent folder, set **Root Directory** to `briefready`.
3. Under **Environment Variables**, add `GEMINI_API_KEY` and `GROQ_API_KEY` for Production. Mark them as sensitive.
4. Keep billing off for the Gemini project to stay on the free plan. If you use a paid key, set a spend limit first, because anyone with the link can run an analysis.
5. Deploy. After changing a variable, deploy again.
6. In the project settings, check that **Deployment Protection** does not ask visitors to log in.

The analysis route asks for up to 180 seconds and the blind-spot route for 120. The Vercel plan must allow that.

## Check the public link

1. Open it in a private window, run "Bakery website" and wait for the blind spots.
2. Copy the client message, reload the page and check that the draft is still there.
3. Open it on a phone using mobile data.
4. Run the browser tests against it. The two tests that need a server without a key skip themselves:

```bash
BASE_URL=https://your-link npx playwright test
```

## If something fails

| Message | Likely cause |
|---|---|
| "AI analysis is not set up on this server yet" | The key is missing or rejected, or the app was not redeployed |
| "The AI service is busy" | The free limit of every provider was reached. See your limits at https://aistudio.google.com/rate-limit |
| "The AI took too long to answer" | The Vercel plan stops the function early, or the provider is slow |

Basic mode keeps working in all three cases.
