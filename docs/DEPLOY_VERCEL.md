# Deploying to Vercel

**Status:** the original Anthropic deployment is live. The Gemini Free Tier path is an optional Preview-only test integration; automated tests use fake provider responses and do not call external AI APIs.

## Architecture on Vercel

```
Browser (React, static files)  --/api/analyze, /api/status-->  Vercel Functions (api/*.ts)  --HTTPS-->  Anthropic or Gemini API
        |                                                          (selected provider's key in Vercel env vars)
        +-- ZIP, review state, Word generation: all in the browser
```

- The static site comes from `npm run build` (`dist`).
- `api/analyze.ts` and `api/status.ts` are Vercel Functions using the Web-standard `Request`/`Response` style (`export async function POST(request)`). They share code with the local dev server via `server/vision/handler.ts`.
- **Word generation runs in the browser**, not on the server. This avoids a Python runtime on Vercel and keeps photos on your computer. It needs no server filesystem.
- `vercel.json` sets `maxDuration` 30 s for the functions, and a SPA rewrite that excludes `/api/`.

## Steps

1. Put the project on GitHub (a **private** repository). `templates/*.docx` and `.env*` are git-ignored on purpose.
2. In Vercel: **Add New, Project**, import the repository. Framework preset: Vite. Build `npm run build`, output `dist` (already in `vercel.json`).
3. For Anthropic, **Settings, Environment Variables** (Production):
   - `ANTHROPIC_API_KEY` = your key
   - `QC_ACCESS_TOKEN` = a long random value (24+ characters). **Required**: the deployed server refuses to analyse without it.
   - optional `ANTHROPIC_MODEL`
4. Deploy. Open the site. In the AI panel enter the access code (the same `QC_ACCESS_TOKEN`) and press **Test connection**.
5. Strongly recommended: enable Vercel **Deployment Protection** (password or Vercel Authentication) so only your team can open the site at all.

## Gemini Free Tier test (Preview only)

This optional path is intended **only for testing with synthetic or explicitly non-confidential images**. Google's unpaid Gemini API terms say submitted content may be used to improve products and may be reviewed by people. Do not send internal site photos, personal information, or confidential material through the Free Tier.

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey). Confirm the project is on the unpaid/free tier. Keep billing disabled if you want requests to stop at free quota limits instead of potentially incurring paid usage.
2. In Vercel **Settings → Environment Variables**, add these variables for **Preview only**, not Production:
   - `VISION_PROVIDER` = `gemini`
   - `GEMINI_API_KEY` = your Google AI Studio key
   - `QC_ACCESS_TOKEN` = a separate long random value (24+ characters)
3. Push the Gemini integration branch to GitHub. Open its Vercel Preview deployment (not the Production domain), enter the access token in the AI panel, and press **Test connection**. It sends a generated synthetic gradient image.
4. For an image-classifier smoke test, use only the synthetic sample archive. Its pattern images test the request/response path, not recognition accuracy for telecom equipment.
5. Free quota and eligible models can change. If quota is exhausted, requests may fail until quota resets. The UI warns that billing depends on the Google project tier.

## Limits and things to know

- Vercel request bodies are limited to about 4.5 MB. Images are resized before sending (about 100 to 300 KB), so this is not an issue at the default resolution.
- Functions have a time limit (set to 30 s). One image takes a few seconds.
- The app is a normal website: anyone with the URL can load the page. Only the access code protects the AI endpoint. Keep that code private.
- The Nokia template is not in the repository. Each user chooses the file from their own disk when generating.
- If the functions fail to start after deployment, check the function logs in Vercel first. A likely cause is import resolution (`.js` suffixes in `server/` and `api/` imports are intentional so that both TypeScript and Node resolve them).
- PDF output is not provided. A browser print-to-PDF is not a reliable substitute, so I did not offer it.
