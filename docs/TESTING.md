# Testing

## Automated (`npm test`)

| File | What it proves |
|---|---|
| `ranking.test.ts` | A licence card whose file name contains "tower" is **not** a Photo Tower candidate; a tower photo named `1.1_1_1.jpg` is; a file name alone never creates an AI suggestion; failed AI produces no fabricated class; filename can only tie-break after the visual threshold; sector labels nudge ranking. |
| `orchestrator.test.ts` | Concurrency limit, retry with provider delay, give-up records a failure (not a result), no retry for bad requests, **a bad credential stops the whole run**, cache reuse (no request), cache not reused across configs, operator stop, client error mapping, cost helpers. |
| `serverHandler.test.ts` | Starts with no credentials and reports unavailable; deployed server without `QC_ACCESS_TOKEN` refuses; wrong token rejected before any provider call; request shape (thinking off, forced tool, no file names, key only in a header); the key never appears in any response; malformed/invalid provider answers become errors, not classifications; 429/401/5xx/400/network mapping. All with a fake `fetch`. |
| `bundleSecurity.test.ts` | Builds the frontend with canary secrets in the environment and checks they, the variable names and `api.anthropic.com` are not in the bundle. |
| `review.test.ts` | Fresh session is unresolved; only `confirm` creates `confirmed`; versioned keys; v0.2 data ignored; wrong schema/archive/damaged records unusable; loading never mutates live state; import validation (JSON, v0.2 files, other archive, unknown slots/fields/images). |
| `fingerprint.test.ts` | SHA-256 vectors; fingerprint depends on content, not just name/size/count. |
| `docxGenerate.test.ts` | Mapping matches the real template; generator refuses on a label mismatch; fields land in the right cells (including composed antenna values and the mail-merge PO field); a confirmed image is inserted byte-for-byte in its mapped cell with aspect ratio kept; other slots untouched; missing/flagged never get a picture; DN stack; **no example-site data anywhere in the package**; checklist section and TOC rows removed; header/section properties kept; unreferenced media pruned. |
| `session.test.ts` | Only confirmed decisions become pictures; a flagged slot's image is not in the file; shared images share one media part; an empty review gives placeholders only. |
| `fields.test.ts`, `processZip.test.ts`, `utils.test.ts` | Validation (ranges, decimal comma, coordinates), ZIP handling, ids. |
| `App.integration.test.tsx` | Full UI: nothing is sent to AI before the button; regression for the card-named-tower incident; previewing never confirms; manual selection of any image; missing with note; AI unavailable; saved sessions offered not applied; v0.2 data ignored; same-name different-content ZIP; Start over confirmation; Finalize blocks without a template. |

## Checks done outside `npm test` on the generated Word file

- Validated with the docx skill's XSD validator against the original template as baseline (no new errors).
- Re-opened with python-docx.
- Rendered with LibreOffice to PDF and inspected visually.

## Not covered (be aware)

- **Microsoft Word** was not available. Open the output in Word and check it.
- **Real browser image pipeline** (`createImageBitmap`, `OffscreenCanvas`, JPEG encode) was not run; jsdom cannot do it.
- **Live Anthropic API** was never called.
- **Vercel deployment** was not performed.
- **Real NDPD evidence** was never used.

## Manual acceptance checklist (about 15 minutes)

1. `npm run dev`, upload `fixtures/sample-evidence.zip`. Inventory lists 11 images; thumbnails and previews load.
2. Overview shows AI available (with a key) or a clear reason (without). **Test connection** works.
3. Press **Analyse**, read the dialog (count, resolution, cost range, what is sent), confirm. Progress moves; usage is shown at the end.
4. Open 10 of your real photos in a separate ZIP and repeat; check the suggestions by eye.
5. Photo review: click thumbnails (nothing becomes confirmed); press **Confirm this image** (becomes confirmed); **Clear**; **Flag**; **Mark missing**.
6. Reload the browser tab, upload the same ZIP: a banner offers the saved review; the session starts blank until you press Restore.
7. Fields: try azimuth 361, latitude 91, a comma decimal, Yes/No.
8. Finalize: with gaps, the file name ends `_INCOMPLETE`. Generate with the template. Open in Word: red placeholders for gaps, your images in the right cells, headers/logos present, nothing after the GPS section, no example site IDs anywhere (also try Word's Find for `31JKB`).
9. Stop the AI mid-run with **Stop**; retry failed.
