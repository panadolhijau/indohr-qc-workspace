import { describe, it, expect } from 'vitest';
import type { ImageAnalysis, VisualCategory } from '../../shared/vision';
import type { InventoryEntry } from '../types';
import type { AiRecordMap } from '../lib/ai/records';
import { slotById } from '../lib/atp/map';
import { filenameHintsOnly, rankForSlot, watermarkSiteMismatch, FILENAME_BONUS } from '../lib/atp/ranking';

let n = 0;
const entry = (path: string): InventoryEntry => ({ id: `e${n++}`, path, name: path.split('/').pop()!, extension: 'jpg', kind: 'image', size: 1000, crc32: n, readable: true });
const analysis = (cats: [VisualCategory, number][], extra: Partial<ImageAnalysis> = {}): ImageAnalysis => ({
  description: 'test', categories: cats.map(([category, score]) => ({ category, score, reason: 'because' })), visibleText: [], sectorHint: null, watermark: null, uncertainty: null, ...extra,
});
const ok = (a: ImageAnalysis): AiRecordMap[string] => ({ status: 'ok', analysis: a, fromCache: false });

const tower = slotById('site_photo_tower')!;

describe('visual-first ranking', () => {
  it('a worker licence/training card whose FILE NAME contains "tower" is NOT a Photo Tower candidate', () => {
    const card = entry('Photos/tower_training_card.jpg');
    const ai: AiRecordMap = { [card.id]: ok(analysis([['person_id_or_certificate', 0.96]])) };
    expect(rankForSlot(tower, [card], ai)).toEqual([]);
    // and it is not offered as an unverified file-name hint either, because the AI HAS looked at it
    expect(filenameHintsOnly(tower, [card], ai)).toEqual([]);
  });

  it('a genuine tower photo with a generic file name (1.1_1_1.jpg) IS a candidate when the AI supports it', () => {
    const t = entry('1.1_1_1.jpg');
    const ai: AiRecordMap = { [t.id]: ok(analysis([['tower_overview', 0.9]])) };
    const r = rankForSlot(tower, [t], ai);
    expect(r).toHaveLength(1);
    expect(r[0].entry.id).toBe(t.id);
    expect(r[0].score).toBeCloseTo(0.9, 2);
  });

  it('a file name alone never creates an AI suggestion (image not analysed)', () => {
    const e = entry('Photos/tower.jpg');
    expect(rankForSlot(tower, [e], {})).toEqual([]);
    expect(filenameHintsOnly(tower, [e], {})).toEqual([e]); // shown only as an unverified hint
  });

  it('a failed AI analysis produces no fabricated classification', () => {
    const e = entry('x.jpg');
    const ai: AiRecordMap = { [e.id]: { status: 'failed', error: { code: 'rate_limited', message: 'busy', retryable: true } } };
    expect(rankForSlot(tower, [e], ai)).toEqual([]);
  });

  it('filename can only break ties AFTER the visual score clears the threshold', () => {
    const weak = entry('tower_weak.jpg');
    const strong = entry('plain.jpg');
    const named = entry('tower_named.jpg');
    const ai: AiRecordMap = {
      [weak.id]: ok(analysis([['tower_overview', 0.12]])), // below threshold: filename cannot rescue it
      [strong.id]: ok(analysis([['tower_overview', 0.8]])),
      [named.id]: ok(analysis([['tower_overview', 0.8]])),
    };
    const r = rankForSlot(tower, [weak, strong, named], ai);
    expect(r.map((c) => c.entry.id)).toEqual([named.id, strong.id]);
    expect(r[0].score - r[1].score).toBeCloseTo(FILENAME_BONUS, 5);
  });

  it('partial matches rank below full matches; unrelated categories are excluded', () => {
    const view = slotById('site_view_site')!;
    const a = entry('a.jpg'), b = entry('b.jpg'), c = entry('c.jpg');
    const ai: AiRecordMap = {
      [a.id]: ok(analysis([['site_surroundings', 0.8]])),
      [b.id]: ok(analysis([['tower_overview', 0.9]])), // partial (weight 0.5) -> 0.45
      [c.id]: ok(analysis([['grounding_cables', 0.99]])),
    };
    expect(rankForSlot(view, [a, b, c], ai).map((x) => x.entry.id)).toEqual([a.id, b.id]);
  });

  it('an antenna photo can be an azimuth candidate, but only as a partial match', () => {
    const az = slotById('azimuth_s1')!;
    const e = entry('antenna.jpg');
    const r = rankForSlot(az, [e], { [e.id]: ok(analysis([['antenna_overview', 0.9]])) });
    expect(r).toHaveLength(1);
    expect(r[0].score).toBeLessThan(0.5);
    const direct = entry('compass.jpg');
    const r2 = rankForSlot(az, [direct], { [direct.id]: ok(analysis([['azimuth_or_compass_reading', 0.9]])) });
    expect(r2[0].score).toBeGreaterThan(r[0].score);
  });

  it('a visible sector label nudges toward the right sector and penalises the wrong one', () => {
    const s1 = slotById('antenna_s1_photo')!;
    const s2 = slotById('antenna_s2_photo')!;
    const e = entry('x.jpg');
    const ai: AiRecordMap = { [e.id]: ok(analysis([['antenna_overview', 0.8]], { sectorHint: 2 })) };
    const forS1 = rankForSlot(s1, [e], ai)[0];
    const forS2 = rankForSlot(s2, [e], ai)[0];
    expect(forS2.score).toBeGreaterThan(forS1.score);
    expect(forS1.sectorConflict).toBe(true);
    expect(forS2.sectorConflict).toBe(false);
  });

  it('ignores non-image files', () => {
    const pdf = { ...entry('tower.pdf'), kind: 'pdf' as const };
    expect(rankForSlot(tower, [pdf], { [pdf.id]: ok(analysis([['tower_overview', 1]])) })).toEqual([]);
  });
});

describe('watermarkSiteMismatch', () => {
  it('flags a different site id, ignores formatting differences and unreadable watermarks', () => {
    expect(watermarkSiteMismatch(analysis([], { watermark: { siteId: '31JKB_0197', azimuthDegrees: null } }), '31JKT_0237')).toBe('31JKB_0197');
    expect(watermarkSiteMismatch(analysis([], { watermark: { siteId: '31jkb 0197', azimuthDegrees: null } }), '31JKB_0197')).toBeNull();
    expect(watermarkSiteMismatch(analysis([], { watermark: null }), '31JKB_0197')).toBeNull();
    expect(watermarkSiteMismatch(analysis([], { watermark: { siteId: 'X', azimuthDegrees: null } }), '')).toBeNull();
  });
});
