# Audit of v0.2: the false "Confirmed by operator" and the "tower" licence card

**Observed:** a photo of an Indonesian worker's training/licence card appeared in the `Photo Tower` slot (its file name contained "tower") and the slot said `Confirmed by operator`, although the operator says they never confirmed it.

Everything below was read from the actual v0.2 source (the delivered `indohr-qc-workspace-v0.2.zip`, verified identical to the working copy). Line numbers refer to that source.

## Findings

| # | Finding | Where in v0.2 | Evidence | Role in the incident |
|---|---|---|---|---|
| F1 | **Clicking a thumbnail confirms it.** The candidate gallery `onClick` calls the same handler as the "Confirm" button, and that handler writes `status: 'confirmed'`. There was no "selected but not confirmed" state at all. The same happens when you pick from "Browse all images". | `SlotReviewPanel.tsx:184` (gallery), `:203` (browse-all), `:123` (confirm button); `App.tsx:112` (`status: 'confirmed'`) | One code path creates `confirmed`, and three different clicks reach it. | **Sufficient on its own.** Previewing a candidate to look at it produced "Confirmed by operator". This is the most likely cause of the operator's observation. |
| F2 | **The card was offered because of its file name.** The Photo Tower rule was `matchGroups: [['tower']]`, matched against the whole path (folder names included), and the "ranking" only counted keyword hits. No image content was ever examined. | `rules.ts` (photo_tower rule); `normalize(path)` at `rules.ts:323` | A file called `tower_training_card.jpg` matches `tower`. | Explains why the card was a candidate and was shown first as the top suggestion. |
| F3 | **Saved sessions were applied silently.** On upload, `loadReviewState(id)` ran and its decisions were set straight into state with no prompt. | `App.tsx:68-69`, `:76` | No banner, no choice. | **Possible contributor.** An earlier test with the same-looking ZIP could silently pre-fill confirmed slots. |
| F4 | **Weak session identity.** Session id = a 32-bit-style string hash of `file name | size | entry count`. | `utils.ts` (`makeSessionId`, `hash = (hash * 31 + ...) \| 0`) | Two different archives with the same name, size and entry count share state. | Possible contributor (collision). |
| F5 | **Autosave ran immediately, even for an empty session**, overwriting any saved review the moment a ZIP was opened, and leaving no way to "start fresh" deliberately. | `App.tsx:92` (effect saving on every state change) | The effect has no "is the user ready" guard. | Contributor to confusion about what was saved. |
| F6 | **Entry ids were a hash of path + index + size**, so a restored decision could point at a different image if a similar archive was opened. | `utils.ts` `makeEntryId` | No content (CRC) in the id. | Possible contributor. |

I cannot tell from here which of F1, F3, F4, F6 actually fired in the operator's browser, because that depends on the browser's stored data. F1 is enough to produce the symptom without any stale data, and it is reproduced by an automated test (below). F3/F4/F6 are separate defects that could also produce a false confirmation from old data. All were fixed.

## Fixes in v0.3

| Finding | Fix | Verified by |
|---|---|---|
| F1 | Previewing is transient UI state and never a decision. The **only** action that creates `confirmed` is the explicit **"Confirm this image"** button. Candidate thumbnails only change the preview. States are labelled differently: *AI suggested* (indigo sparkle, a recommendation) vs *Confirmed by operator* (green check, a human decision). | `App.integration.test.tsx`: "REGRESSION: a card named tower ... previewing never confirms"; `review.test.ts` |
| F2 | Ranking is **visual first**: only images with a successful AI analysis can be "AI suggested". The file name adds at most +0.03 and only after the visual score already clears the threshold. A name alone never creates a suggestion. Un-analysed images with a matching name appear only in a separate, warned "File-name hints (not visually verified)" list. | `ranking.test.ts` (card named tower is not a candidate; generic name tower is; failed AI gives no fabricated class) |
| F3 | A saved review is only **offered** in a banner ("Restore saved review" / "Start fresh"). A new upload always starts blank. | `App.integration.test.tsx` ("saved sessions are never applied silently") |
| F4, F6 | Archive **content fingerprint** = SHA-256 over sorted (path, size, CRC32) from the ZIP directory. Entry ids include the CRC. | `fingerprint.test.ts`; `App.integration.test.tsx` (same name, different content gets no saved review) |
| F5 | Autosave starts only after the operator has chosen restore/fresh, and never writes an untouched empty session. Save failures are shown in a banner. | `App.integration.test.tsx` |
| Persistence | Storage keys are versioned (`indohr-qc:v3:...`). Data from v0.2 (different key and format) is ignored. Saved records must match schema, version and fingerprint, otherwise they are reported as unusable and not applied. | `review.test.ts` |
| Import | Review-file import is validated with a schema, must match the current archive's fingerprint, rejects unknown slots/fields/images and v0.2 files, and asks before replacing. | `review.test.ts` |
| Start over | Asks for confirmation when there are decisions and explains that progress is saved in the browser and can be exported first. | `App.integration.test.tsx` |

Not done on purpose: the operator is never told to delete all browser storage as a workaround.
