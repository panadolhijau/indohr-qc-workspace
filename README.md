# IndoHR QC Workspace v0.3.1

Internal QC assistant for Nokia Surge ATP evidence. **Not an official Nokia application**; it never logs into or submits anything to NDPD or Nokia.

**Workflow:** you download the evidence ZIP from NDPD by hand, upload it here, an AI vision model *suggests* which photo fits each ATP slot, you preview and *confirm* every choice yourself, you type the ATP fields, and the app fills the real Nokia ATP Word template and gives you an editable .docx.

> New to VS Code? Start with **SETUP_WINDOWS.md**. Day-to-day use, API key and what to do when the Nokia template changes (in Indonesian): **docs/PAKAI_SEHARI_HARI.md**. On Windows you can also double-click **START_QC.bat**.

## What changed from v0.2

- **Image content is analysed**, not file names (opt-in, costs money, shown before sending). See `docs/DATA_HANDLING_AND_COST.md`.
- **Operator control:** clicking a photo only previews it. Only the **Confirm this image** button creates a decision. AI suggestions and human decisions look different. See `docs/AUDIT_v0.2.md` for the bug this fixes.
- **Real Word generation** from the supplied template, with a mapping that checks labels before writing anything. See `docs/ATP_TEMPLATE_MAPPING.md`.
- **Safer saved state:** versioned storage, content fingerprint of the ZIP, nothing restored without a click.
- **74 slots, not 38.** The template was inspected at XML level; many cells that I first read as one slot are several photos (for example 3 grounding photos per sector, 4 GPS photos, 2 antenna-height photos per sector, 3 RRU photos per sub-sector).

## Quick start (any OS)

```bash
npm install
npm test            # no paid API calls
npm run build
npm run dev         # http://localhost:5173
```

On Windows PowerShell use `npm.cmd` instead of `npm` (see SETUP_WINDOWS.md). For AI analysis copy `.env.example` to `.env.local` and add your key.

## How it fits together

```
src/                    React + TypeScript + Vite (runs in the browser)
  lib/archive, lib/zip  ZIP reading, content fingerprint
  lib/ai                API client, orchestrator (concurrency, retry, cache), cost
  lib/atp               template map, ranking, fields, DOCX engine (docx/)
  lib/review            decisions reducer, versioned persistence, validated import/export
  features/             Overview, Inventory, Photo review, ATP fields, Finalize, Recovery
shared/vision.ts        the AI result schema + taxonomy (browser and server share it)
server/vision/          provider interface, Anthropic adapter, request handler
api/                    Vercel Functions (thin wrappers around the handler)
server/devPlugin.ts     serves the same /api/* routes in `npm run dev`
config/atp-template-map.v1.json   machine-readable slot/field -> template cell mapping
scripts/                build-template-map.mjs, make-sample-zip.mjs
templates/              the Nokia ATP template (git-ignored: it contains example-site data)
fixtures/sample-evidence.zip      synthetic test ZIP
```

## Tests

`npm test` runs 123 automated tests in 12 files. They use fake providers and a fake `fetch`; **no paid API is ever called**. They cover: ranking (including the "tower" licence-card case), the AI orchestrator, the server handler and its security rules, review state and persistence, import validation, the DOCX engine against the real template, and a full UI workflow. A test also builds the production bundle with canary secrets and checks they are not in it. Details and what is NOT covered: `docs/TESTING.md`.

## Known limitations

- **Not tested** in: Microsoft Word itself, a real browser's image pipeline (the JPEG resize uses canvas; tests run in jsdom), the live Anthropic API (no paid calls were made), or a real Vercel deployment. The DOCX output was checked with an XSD validator, python-docx and a LibreOffice render. See `docs/TESTING.md` for a manual checklist.
- **No accuracy claim.** Nobody has measured how well the AI classifies your photos. Run a pilot on 30 to 50 photos.
- The AI cannot tell Sector 1 from Sector 2 unless a label is visible. Antenna photos will be offered to all sectors; you decide.
- Azimuth, antenna height and mechanical values are numbers **you type**; they are not read from photos. A visible compass azimuth in a photo watermark is shown to you as information only.
- PDF and spreadsheet contents are not analysed. PDF output is not offered.
- The generated file ends **before** "SITE ACCEPTANCE DOCUMENT CHECKLIST" (and the table-of-contents rows for those sections are removed). If another team must continue in the same file, a different mode is needed.
- Processing runs on the browser's main thread; very large ZIPs may feel slow.
- Review decisions live in this browser only (plus an exportable file). Nothing syncs between computers.

## Open questions about the template (mapping marks these "inferred")

1. How many **Delivery Note** images are required? (the example has 5 stacked slices; the app allows 1 to 8.)
2. The empty area under **"1. Site Location (Google Earth)"**: is it for a Google Earth screenshot? (optional slot, inferred.)
3. Meaning of unlabeled cells: the photo directly under "BBU Installation", the second **CPRI** photo, the photo under "Outdoor APRA power supply", the three **Grounding** photos per sector, the four **Grounding at BBU** photos, the four **GPS** photos.
4. Should the output stay truncated before the checklist, or keep it untouched for hand-off?
