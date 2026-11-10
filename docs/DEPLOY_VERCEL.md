# Deploying to Vercel

**Status: not verified on a live Vercel deployment.** I could not deploy from my environment. What was verified: the production build succeeds, the `/api` handlers are covered by unit tests with a fake provider, and the same handlers run in the local dev server. Treat your first deployment as the real test and expect to adjust something.

## Architecture on Vercel

```
Browser (React, static files)  --/api/analyze, /api/status-->  Vercel Functions (api/*.ts)  --HTTPS-->  Anthropic API
        |                                                          (key in Vercel env vars)
        +-- ZIP, review state, Word generation: all in the browser
```

- The static site comes from `npm run build` (`dist`).
- `api/analyze.ts` and `api/status.ts` are Vercel Functions using the Web-standard `Request`/`Response` style (`export async function POST(request)`). They share code with the local dev server via `server/vision/handler.ts`.
- **Word generation runs in the browser**, not on the server. This avoids a Python runtime on Vercel and keeps photos on your computer. It needs no server filesystem.
- `vercel.json` sets `maxDuration` 30 s for the functions, and a SPA rewrite that excludes `/api/`.

## Steps

1. Put the project on GitHub (a **private** repository). `templates/*.docx` and `.env*` are git-ignored on purpose.
2. In Vercel: **Add New, Project**, import the repository. Framework preset: Vite. Build `npm run build`, output `dist` (already in `vercel.json`).
3. **Settings, Environment Variables** (Production): 
   - `ANTHROPIC_API_KEY` = your key
   - `QC_ACCESS_TOKEN` = a long random value (24+ characters). **Required**: the deployed server refuses to analyse without it.
   - optional `ANTHROPIC_MODEL`
4. Deploy. Open the site. In the AI panel enter the access code (the same `QC_ACCESS_TOKEN`) and press **Test connection**.
5. Strongly recommended: enable Vercel **Deployment Protection** (password or Vercel Authentication) so only your team can open the site at all.

## Limits and things to know

- Vercel request bodies are limited to about 4.5 MB. Images are resized before sending (about 100 to 300 KB), so this is not an issue at the default resolution.
- Functions have a time limit (set to 30 s). One image takes a few seconds.
- The app is a normal website: anyone with the URL can load the page. Only the access code protects the AI endpoint. Keep that code private.
- The Nokia template is not in the repository. Each user chooses the file from their own disk when generating.
- If the functions fail to start after deployment, check the function logs in Vercel first. A likely cause is import resolution (`.js` suffixes in `server/` and `api/` imports are intentional so that both TypeScript and Node resolve them).
- PDF output is not provided. A browser print-to-PDF is not a reliable substitute, so I did not offer it.
