/**
 * Candidate ranking for an ATP slot.
 *
 * What a score means: a RELATIVE ranking of how well an image's analysed
 * visual content matches what the slot usually contains. It is not a QC
 * verdict and says nothing about whether the photo meets Nokia standards.
 *
 * Rules (all tested):
 * - Only images with a successful AI analysis can be "AI suggested".
 * - The visual score decides. Filename gives at most +0.03 and ONLY after the
 *   visual score already clears the threshold; a filename alone is never
 *   enough (the v0.2 "tower.jpg" licence-card incident).
 * - A sector label visible in the image nudges ranking toward that sector's
 *   slot; it never creates a candidate by itself.
 */
import type { ImageAnalysis, VisualCategory } from '../../../shared/vision';
import type { InventoryEntry } from '../../types';
import type { AiRecordMap } from '../ai/records';
import type { AtpSlot } from './map';

export const DEFAULT_THRESHOLD = 0.3;
export const FILENAME_BONUS = 0.03;

export interface RankedCandidate {
  entry: InventoryEntry;
  score: number;
  analysis: ImageAnalysis;
  /** Plain-language reasons shown to the operator. */
  reasons: string[];
  /** Image states a sector that differs from the slot's sector. */
  sectorConflict: boolean;
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[_\-./\\]+/g, ' ');
}

export function filenameMentions(slot: Pick<AtpSlot, 'hints'>, entry: Pick<InventoryEntry, 'path'>): boolean {
  const p = ` ${norm(entry.path)} `;
  return slot.hints.some((h) => p.includes(norm(h).trim() ? ` ${norm(h).trim()}` : '\u0000'));
}

export function visualScore(slot: Pick<AtpSlot, 'visual'>, analysis: ImageAnalysis): { score: number; best?: { category: VisualCategory; raw: number; weight: number; reason: string } } {
  let score = 0;
  let best: { category: VisualCategory; raw: number; weight: number; reason: string } | undefined;
  for (const c of analysis.categories) {
    const rel = slot.visual.find((v) => v.category === c.category);
    if (!rel) continue;
    const s = c.score * rel.weight;
    if (s > score) {
      score = s;
      best = { category: c.category, raw: c.score, weight: rel.weight, reason: c.reason };
    }
  }
  return { score, best };
}

export function rankForSlot(slot: AtpSlot, entries: InventoryEntry[], ai: AiRecordMap, threshold = DEFAULT_THRESHOLD): RankedCandidate[] {
  const out: RankedCandidate[] = [];
  for (const entry of entries) {
    if (entry.kind !== 'image') continue;
    const rec = ai[entry.id];
    if (!rec || rec.status !== 'ok') continue;
    const a = rec.analysis;
    const { score: base, best } = visualScore(slot, a);
    if (!best || base < threshold) continue;

    let score = base;
    const reasons: string[] = [
      `AI saw "${best.category.replace(/_/g, ' ')}" (${best.raw.toFixed(2)})${best.weight < 1 ? `, a partial match for this slot (x${best.weight})` : ''}: ${best.reason}`,
    ];
    let sectorConflict = false;
    if (slot.sector && a.sectorHint) {
      if (a.sectorHint === slot.sector) {
        score += 0.1;
        reasons.push(`A label in the image says Sector ${a.sectorHint}.`);
      } else {
        sectorConflict = true;
        score *= 0.6;
        reasons.push(`A label in the image says Sector ${a.sectorHint}, but this slot is Sector ${slot.sector}.`);
      }
    }
    if (filenameMentions(slot, entry)) {
      score += FILENAME_BONUS;
      reasons.push('File name also mentions this topic (minor tie-breaker only).');
    }
    out.push({ entry, score: Math.min(score, 1.5), analysis: a, reasons, sectorConflict });
  }
  out.sort((x, y) => y.score - x.score || x.entry.path.localeCompare(y.entry.path));
  return out;
}

/**
 * Images with NO successful AI analysis whose file name mentions the slot.
 * These are shown separately and clearly labelled "not visually verified".
 * They are never presented as AI suggestions.
 */
export function filenameHintsOnly(slot: AtpSlot, entries: InventoryEntry[], ai: AiRecordMap): InventoryEntry[] {
  return entries.filter((e) => e.kind === 'image' && ai[e.id]?.status !== 'ok' && filenameMentions(slot, e));
}

/** True when a camera-app watermark in the image names a different site than the one the operator entered. */
export function watermarkSiteMismatch(analysis: ImageAnalysis, siteId: string | undefined): string | null {
  const seen = analysis.watermark?.siteId;
  if (!seen || !siteId?.trim()) return null;
  const n = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return n(seen) && n(seen) !== n(siteId) ? seen : null;
}
