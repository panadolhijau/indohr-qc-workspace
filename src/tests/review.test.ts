import { describe, it, expect, beforeEach } from 'vitest';
import { emptyReview, reviewReducer, slotDisplayStatus, duplicateAssignments } from '../lib/review/model';
import { loadSavedReview, saveReview, STORAGE_NS, SCHEMA_VERSION, APP_VERSION, type SavedReview } from '../lib/review/persistence';
import { buildExport, parseImport } from '../lib/review/exchange';

const NOW = '2026-10-20T10:00:00.000Z';
const FP = 'f'.repeat(40);

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), _m: m };
}

describe('review reducer', () => {
  it('a fresh session has no decisions: every slot is unresolved', () => {
    const s = emptyReview();
    expect(Object.keys(s.decisions)).toHaveLength(0);
    expect(slotDisplayStatus(s, { id: 'site_photo_tower' }, false)).toBe('unresolved');
  });

  it('an AI candidate is displayed as "ai-suggested", never as confirmed', () => {
    expect(slotDisplayStatus(emptyReview(), { id: 'site_photo_tower' }, true)).toBe('ai-suggested');
  });

  it('only the explicit confirm action creates a confirmed decision', () => {
    let s = emptyReview();
    s = reviewReducer(s, { type: 'setField', fieldId: 'siteId', value: 'X' });
    s = reviewReducer(s, { type: 'flag', slotId: 'site_photo_tower', entryId: 'e1', note: 'blurry', now: NOW });
    expect(s.decisions.site_photo_tower.status).toBe('flagged');
    s = reviewReducer(s, { type: 'confirm', slotId: 'site_photo_tower', entryId: 'e1', now: NOW });
    expect(s.decisions.site_photo_tower).toMatchObject({ status: 'confirmed', entryId: 'e1' });
  });

  it('clear removes the decision; confirm can be replaced; reset empties everything', () => {
    let s = reviewReducer(emptyReview(), { type: 'confirm', slotId: 'a', entryId: 'e1', now: NOW });
    s = reviewReducer(s, { type: 'confirm', slotId: 'a', entryId: 'e2', now: NOW });
    expect(s.decisions.a.entryId).toBe('e2');
    s = reviewReducer(s, { type: 'clear', slotId: 'a' });
    expect(s.decisions.a).toBeUndefined();
    s = reviewReducer(s, { type: 'missing', slotId: 'b', note: ' not shot ', now: NOW });
    expect(s.decisions.b).toMatchObject({ status: 'missing', note: 'not shot' });
    expect(reviewReducer(s, { type: 'reset' })).toEqual(emptyReview());
  });

  it('marking evidence missing stores no image for that slot', () => {
    const s = reviewReducer(emptyReview(), { type: 'missing', slotId: 'gps_1', now: NOW });
    expect(s.decisions.gps_1.entryId).toBeUndefined();
  });

  it('detects the same image confirmed for several slots', () => {
    let s = reviewReducer(emptyReview(), { type: 'confirm', slotId: 'a', entryId: 'e1', now: NOW });
    s = reviewReducer(s, { type: 'confirm', slotId: 'b', entryId: 'e1', now: NOW });
    s = reviewReducer(s, { type: 'confirm', slotId: 'c', entryId: 'e2', now: NOW });
    expect([...duplicateAssignments(s)]).toEqual([['e1', ['a', 'b']]]);
  });
});

describe('persistence', () => {
  const saved = (over: Partial<SavedReview> = {}): SavedReview => ({
    schema: SCHEMA_VERSION, appVersion: APP_VERSION, archive: { fingerprint: FP, name: 'Temp.zip', size: 1, entryCount: 2 }, savedAt: NOW,
    state: reviewReducer(emptyReview(), { type: 'confirm', slotId: 'site_photo_tower', entryId: 'e1', now: NOW }), ...over,
  });
  let st: ReturnType<typeof mem>;
  beforeEach(() => { st = mem(); });

  it('uses a versioned namespace key', () => {
    expect(saveReview(saved(), st)).toBe(true);
    expect([...st._m.keys()][0].startsWith(`${STORAGE_NS}:review:`)).toBe(true);
    expect(STORAGE_NS).toContain('v3');
  });

  it('finds a saved review for the same archive fingerprint only', () => {
    saveReview(saved(), st);
    expect(loadSavedReview(FP, st).kind).toBe('found');
    expect(loadSavedReview('0'.repeat(40), st).kind).toBe('none');
  });

  it('IGNORES old-version data written under the v0.2 key (cannot silently confirm anything)', () => {
    st.setItem('indohr-qc-review:temp-zip_123456', JSON.stringify({ formatVersion: 1, decisions: [{ categoryId: 'photo_tower', status: 'confirmed', selectedEntryId: 'e1' }] }));
    expect(loadSavedReview(FP, st).kind).toBe('none');
  });

  it('refuses incompatible schema, wrong-archive and damaged records', () => {
    st.setItem(`${STORAGE_NS}:review:${FP}`, JSON.stringify({ ...saved(), schema: 2 }));
    expect(loadSavedReview(FP, st).kind).toBe('unusable');
    st.setItem(`${STORAGE_NS}:review:${FP}`, JSON.stringify(saved({ archive: { fingerprint: 'a'.repeat(40), name: 'x', size: 1, entryCount: 1 } })));
    expect(loadSavedReview(FP, st).kind).toBe('unusable');
    st.setItem(`${STORAGE_NS}:review:${FP}`, '{not json');
    expect(loadSavedReview(FP, st).kind).toBe('unusable');
  });

  it('reports a failed write honestly', () => {
    const broken = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
    expect(saveReview(saved(), broken)).toBe(false);
  });

  it('loading never changes live state (it only returns data for the UI to offer)', () => {
    saveReview(saved(), st);
    const live = emptyReview();
    loadSavedReview(FP, st);
    expect(live).toEqual(emptyReview());
  });
});

describe('review file import', () => {
  const ids = new Set(['e1', 'e2']);
  const good = () => buildExport(reviewReducer(emptyReview(), { type: 'confirm', slotId: 'site_photo_tower', entryId: 'e1', now: NOW }), { fingerprint: FP, name: 'Temp.zip', entryCount: 2 }, NOW);

  it('accepts a valid export for the same archive', () => {
    const r = parseImport(JSON.stringify(good()), { fingerprint: FP, entryIds: ids });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.decisions.site_photo_tower.entryId).toBe('e1');
  });
  it('rejects invalid JSON, wrong shape, v0.2 files', () => {
    expect(parseImport('nope', { fingerprint: FP, entryIds: ids })).toMatchObject({ ok: false });
    expect(parseImport('{"a":1}', { fingerprint: FP, entryIds: ids })).toMatchObject({ ok: false });
    const v2 = parseImport(JSON.stringify({ formatVersion: 1, decisions: [] }), { fingerprint: FP, entryIds: ids });
    expect(v2.ok).toBe(false);
    if (!v2.ok) expect(v2.error).toMatch(/v0\.2/);
  });
  it('rejects a review that belongs to a different archive', () => {
    const r = parseImport(JSON.stringify(good()), { fingerprint: 'b'.repeat(40), entryIds: ids });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/different archive/);
  });
  it('rejects unknown slots, unknown fields, missing images, and confirmed-without-image', () => {
    const base = good();
    expect(parseImport(JSON.stringify({ ...base, decisions: [{ ...base.decisions[0], slotId: 'nope' }] }), { fingerprint: FP, entryIds: ids }).ok).toBe(false);
    expect(parseImport(JSON.stringify({ ...base, fields: { bogus: 'x' } }), { fingerprint: FP, entryIds: ids }).ok).toBe(false);
    expect(parseImport(JSON.stringify(base), { fingerprint: FP, entryIds: new Set(['zzz']) }).ok).toBe(false);
    expect(parseImport(JSON.stringify({ ...base, decisions: [{ slotId: 'site_photo_tower', status: 'confirmed', updatedAt: NOW }] }), { fingerprint: FP, entryIds: ids }).ok).toBe(false);
  });
});
