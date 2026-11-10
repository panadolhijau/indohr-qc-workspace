# Data handling, provider choice and cost

## 1. What leaves your computer, and when

| Data | Where it goes | When |
|---|---|---|
| The ZIP and every file in it | Stays in the browser tab (read with JSZip). Never uploaded as a whole. | Always local |
| **Photos**, one request each, resized to at most 768/1024/1536 px (default 1024) and re-encoded as JPEG | Browser, then **this application's own server** (`/api/analyze`: your PC while developing, a Vercel Function when deployed), then the **AI provider** (Anthropic API) | **Only after you press "Analyse" and confirm the dialog.** Never on upload. |
| File names and folder paths | Not sent. Only an opaque id (`e12_ab34...`) travels with the image. | n/a |
| PDFs, spreadsheets, other files | Not sent. Not analysed in this version. | n/a |
| Your decisions and typed ATP fields | Saved in this browser's local storage. Not sent anywhere. | Auto-save |
| The Word template | Chosen from your disk, processed in the browser. Not uploaded. | When you generate |
| The generated .docx | Built in the browser and downloaded. Not uploaded. | When you generate |
| API key and access code | Only in server environment variables (`.env.local` locally, Vercel settings when deployed). Never in browser code (a test builds the app with canary secrets and checks the bundle). The access code you type in the browser is held in `sessionStorage` (cleared when the tab closes). | n/a |

The application server does not store images and does not log image contents, keys or tokens. It logs nothing about request bodies.

**Retention at the provider.** Photos sent for analysis are subject to the provider's terms. I have not verified Anthropic's current retention and training terms for the API and will not state them from memory. Before sending real Nokia/IndoHR photos, read Anthropic's current commercial terms and data-retention page, and confirm with your company that this is acceptable for this project. (You told me cloud processing is authorised; this is only to make the terms explicit.)

**The Word template contains example-site data** (site 31JKB_0197 and others) and real photos. `templates/*.docx` is in `.gitignore` so it is not pushed to a public repository by accident. The generator removes every example photo and value from the output (a test searches the whole package for the example strings).

## 2. Provider choice

What I could check on 2026-10-20, and what I could not.

| Criterion | Claude Haiku 5.5 (`claude-haiku-5-5`) | Google Gemini Flash-Lite tier | OpenAI small models |
|---|---|---|---|
| Image input | Yes (official docs) | Yes | Yes |
| Structured output | Forced tool call with JSON schema (used here); plus structured-output mode | JSON schema response mode | JSON schema mode |
| Price (list) | $0.10 per M input, $0.50 per M output tokens for prompts under 100K tokens (from launch coverage; verify on Anthropic's pricing page) | Roughly similar low range, but third-party price pages disagree and the model line-up is changing (some models announced for deprecation). **Not verified.** | **Not researched.** |
| Notes | Released 2026-10-07 (very new). Adaptive thinking is on by default and billed as output tokens, so this app disables it (`thinking: disabled`, `effort: low`). New tokenizer uses roughly 30% more tokens for the same text. | Fast moving model names make long-term maintenance harder. | n/a |
| Quality on Indonesian telecom tower/equipment photos | **Not measured by me.** No vendor was tested on your photos. | Not measured | Not measured |

**Recommendation: Claude Haiku 5.5 as the primary provider**, because the API contract is documented and stable, it supports images and schema-bound output, and the price per image is very low at the sizes we send. **Conflict of interest, stated plainly:** I am Claude, made by Anthropic. Treat this recommendation as informed by documentation and pricing only, not by a benchmark. **Do a pilot** with 30 to 50 of your own photos before relying on it, and compare against a second provider if the results disappoint. Cost is not the deciding factor at this scale (see below); accuracy on your photos is.

**Replaceable by design.** `server/vision/provider.ts` defines a small `VisionProvider` interface. To switch vendors, add a file next to `server/vision/anthropic.ts` that implements it, and select it in `handler.ts`. The rest of the app depends only on the validated `ImageAnalysis` shape in `shared/vision.ts`.

**Not verified against the live API.** I made no paid API call. The request shape is covered by unit tests with a fake `fetch`, and follows the official Haiku 5.5 documentation I read (model id, `thinking`, `output_config.effort`, forced `tool_choice`). If the provider rejects a parameter, the app shows the provider's message. Use **Test connection** (Overview tab) first: it sends one tiny synthetic image and reports the result.

## 3. Cost

Pricing: **a Claude chat subscription (Pro/Max) does not include API usage.** The API is billed separately by tokens on a console account, with prepaid credit and a spend limit you can set. The same is true for ChatGPT and Gemini subscriptions versus their APIs.

Estimate for one archive (list prices above, 1024 px images, default). Per image roughly 1,500 to 3,500 input tokens (the resized photo + our instructions + schema) and 200 to 450 output tokens:

| Images | Estimated range |
|---|---|
| 100 | about $0.03 to $0.06 |
| 300 | about $0.08 to $0.17 |
| 1,000 | about $0.25 to $0.58 |

These are **estimates**. Token counts vary with the image, the provider's tokenizer and prompt length, and prices change. The app shows (a) a range before you send anything, and (b) the usage the provider actually reported after the run. Photos already analysed (same bytes, same settings) are cached in your browser and cost nothing next time.

Cost controls built in: you must press the button and confirm; image resolution (768/1024/1536 px); at most 1 to 5 parallel requests; retry with backoff on rate limits; a bad API key stops the whole run immediately instead of failing hundreds of times; failed images can be retried alone; **Stop** button.

## 4. Security notes

- Keys live only in server environment variables. They are not `VITE_` variables.
- A deployed server **refuses to analyse** unless `QC_ACCESS_TOKEN` is set, and every request must carry it. Otherwise anyone who found the URL could spend your API credit.
- Requests are validated (schema, image type, size cap of about 2.2 MB of image data per request; Vercel's request limit is 4.5 MB).
- Provider answers are validated against a strict schema. A malformed answer is reported as a failure; it is never turned into a classification.
