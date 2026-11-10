# Data handling, provider choice and cost

## 1. What leaves your computer, and when

| Data | Where it goes | When |
|---|---|---|
| The ZIP and every file in it | Stays in the browser tab (read with JSZip). Never uploaded as a whole. | Always local |
| **Photos**, one request each, resized to at most 768/1024/1536 px (default 1024) and re-encoded as JPEG | Browser, then **this application's own server** (`/api/analyze`: your PC while developing, a Vercel Function when deployed), then the configured AI provider (Anthropic or Gemini) | **Only after you press "Analyse" and confirm the dialog.** Never on upload. |
| File names and folder paths | Not sent. Only an opaque id (`e12_ab34...`) travels with the image. | n/a |
| PDFs, spreadsheets, other files | Not sent. Not analysed in this version. | n/a |
| Your decisions and typed ATP fields | Saved in this browser's local storage. Not sent anywhere. | Auto-save |
| The Word template | Chosen from your disk, processed in the browser. Not uploaded. | When you generate |
| The generated .docx | Built in the browser and downloaded. Not uploaded. | When you generate |
| API key and access code | Only in server environment variables (`.env.local` locally, Vercel settings when deployed). Never in browser code (a test builds the app with canary secrets and checks the bundle). The access code you type in the browser is held in `sessionStorage` (cleared when the tab closes). | n/a |

The application server does not store images and does not log image contents, keys or tokens. It logs nothing about request bodies.

**Provider data terms.** Review the provider terms and confirm with your company before sending real Nokia/IndoHR photos.

- **Gemini unpaid/free tier:** Google states submitted content may be used to improve products and human reviewers may process API inputs and outputs. Google explicitly says not to submit sensitive, confidential, or personal information to unpaid services. The optional Gemini integration is for synthetic/non-confidential testing only.
- **Gemini paid tier:** Google's terms distinguish paid services and state submitted content is not used to improve products. This still requires company approval and review of current terms.
- **Anthropic API:** photos are processed under the applicable Anthropic commercial API terms; verify current retention and training terms before use.

**The Word template contains example-site data** (site 31JKB_0197 and others) and real photos. `templates/*.docx` is in `.gitignore` so it is not pushed to a public repository by accident. The generator removes every example photo and value from the output (a test searches the whole package for the example strings).

## 2. Provider choice

What I checked on 2026-11-10; model availability, prices and terms can change.

| Criterion | Claude Haiku 5.5 (`claude-haiku-5-5`) | Google Gemini 3.6 Flash (`gemini-3.6-flash`) |
|---|---|---|
| Image input | Yes (official docs) | Yes (official docs) |
| Structured output | Forced tool call with JSON schema | JSON schema response mode |
| Cost/data terms | $0.10/M input and $0.50/M output tokens (prompts up to 100K); API usage is prepaid or invoiced under the account's billing setup | Free quota is available for eligible models; quota limits apply. Unpaid-tier content may be used to improve products and may be reviewed by people. |
| Safety note | API is separate from Claude chat subscriptions | The free-tier path is for synthetic/non-confidential tests only; don't submit internal evidence |
| Quality on Indonesian telecom tower/equipment photos | **Not measured.** | **Not measured.** |

Anthropic remains the default provider for production. Gemini is an opt-in provider for Preview testing; set `VISION_PROVIDER=gemini` and `GEMINI_API_KEY` server-side. Do not use Google's unpaid tier with real QC evidence. Review Google's [model availability](https://ai.google.dev/gemini-api/docs/models), [pricing](https://ai.google.dev/gemini-api/docs/pricing), and [API terms](https://ai.google.dev/gemini-api/docs/terms) before setup; availability and terms can change. No model has been benchmarked on actual telecom site photos; all output remains a suggestion that a person must review.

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

The estimate above applies only to Claude Haiku 5.5 at the checked list price. For Gemini, the free tier is quota-limited rather than priced per run in the UI; if the Google project is configured for paid usage, charges may apply. Check AI Studio quota and billing before sending images.

Cost controls built in: you must press the button and confirm; image resolution (768/1024/1536 px); at most 1 to 5 parallel requests; retry with backoff on rate limits; a bad API key stops the whole run immediately instead of failing hundreds of times; failed images can be retried alone; **Stop** button.

## 4. Security notes

- Keys live only in server environment variables. They are not `VITE_` variables.
- A deployed server **refuses to analyse** unless `QC_ACCESS_TOKEN` is set, and every request must carry it. Otherwise anyone who found the URL could spend your API credit.
- Requests are validated (schema, image type, size cap of about 2.2 MB of image data per request; Vercel's request limit is 4.5 MB).
- Provider answers are validated against a strict schema. A malformed answer is reported as a failure; it is never turned into a classification.
