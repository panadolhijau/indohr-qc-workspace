// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import JSZip from 'jszip';
import { buildAtpDocument, completeness, outputFileName } from '../lib/atp/session';
import { emptyReview, reviewReducer, type ReviewState } from '../lib/review/model';
import { readImageMeta } from '../lib/atp/docx/imageInfo';
import { openTemplate } from '../lib/atp/docx/template';
import { getCell } from '../lib/atp/docx/template';
import { NS, descendants, textOf } from '../lib/atp/docx/xml';
import { ATP_SLOTS } from '../lib/atp/map';
import { makePng } from './helpers/png';

const TEMPLATE = readFileSync(resolve(__dirname, '../../templates/SA_ATP_TEMPLATE_SITE_ID_SITE_NAME_PER_15_OKTOBER_2026.docx'));
const NOW = '2026-10-20T00:00:00.000Z';
const blobs: Record<string, Uint8Array> = { towerImg: makePng(300, 400, [220, 40, 40]), otherImg: makePng(400, 300, [40, 40, 220]) };
const readBlob = async (id: string) => new Blob([blobs[id] as unknown as BlobPart]);
let prepareCalls = 0;
const prepare = async (b: Blob) => {
  prepareCalls++;
  const bytes = new Uint8Array(await b.arrayBuffer());
  const m = readImageMeta(bytes)!;
  return { bytes, mime: m.mime, width: m.width, height: m.height };
};

function state(): ReviewState {
  let s = emptyReview();
  s = reviewReducer(s, { type: 'confirm', slotId: 'site_photo_tower', entryId: 'towerImg', now: NOW });
  s = reviewReducer(s, { type: 'confirm', slotId: 'site_view_site', entryId: 'towerImg', now: NOW }); // same image reused
  s = reviewReducer(s, { type: 'flag', slotId: 'bbu_cabinet', entryId: 'otherImg', note: 'blurry', now: NOW }); // flagged WITH an image
  s = reviewReducer(s, { type: 'missing', slotId: 'mcb_installation', note: 'retake', now: NOW });
  return s;
}

describe('buildAtpDocument (operator decisions -> Word file)', () => {
  it('turns ONLY confirmed decisions into pictures; flagged and missing never insert an image', async () => {
    prepareCalls = 0;
    const { bytes, report } = await buildAtpDocument({ templateBytes: TEMPLATE, state: state(), readBlob, prepare });
    expect(report.inserted.sort()).toEqual(['site_photo_tower', 'site_view_site']);
    const tpl = await openTemplate(bytes);
    const flagged = getCell(tpl, { table: 6, row: 3, cell: 0 })!; // bbu_cabinet
    const missing = getCell(tpl, { table: 6, row: 3, cell: 2 })!; // mcb_installation
    expect(descendants(flagged, 'drawing', NS.w)).toHaveLength(0);
    expect(textOf(flagged)).toContain('[FLAGGED FOR REVIEW');
    expect(descendants(missing, 'drawing', NS.w)).toHaveLength(0);
    expect(textOf(missing)).toContain('[MISSING EVIDENCE');
    // the flagged slot's image must not appear anywhere in the package
    const z = await JSZip.loadAsync(bytes);
    const media = await Promise.all(Object.keys(z.files).filter((n) => /qc_evidence/.test(n)).map((n) => z.file(n)!.async('uint8array')));
    expect(media.some((m) => Buffer.from(m).equals(Buffer.from(blobs.otherImg)))).toBe(false);
  });

  it('prepares each distinct image once and shares one media part when it is used in two slots', async () => {
    prepareCalls = 0;
    const { bytes } = await buildAtpDocument({ templateBytes: TEMPLATE, state: state(), readBlob, prepare });
    expect(prepareCalls).toBe(1);
    const z = await JSZip.loadAsync(bytes);
    expect(Object.keys(z.files).filter((n) => /word\/media\/qc_evidence/.test(n))).toHaveLength(1);
  });

  it('a completely empty review produces a document of red placeholders and no evidence pictures', async () => {
    const { bytes, report } = await buildAtpDocument({ templateBytes: TEMPLATE, state: emptyReview(), readBlob, prepare });
    const z = await JSZip.loadAsync(bytes);
    expect(Object.keys(z.files).some((n) => /qc_evidence/.test(n))).toBe(false);
    expect(report.inserted).toEqual([]);
    expect(report.missingFields.length).toBeGreaterThan(10);
    const xml = await z.file('word/document.xml')!.async('string');
    expect(xml).toContain('[NOT PROVIDED');
  });

  it('fails loudly if a confirmed image is gone, rather than silently dropping it', async () => {
    await expect(buildAtpDocument({ templateBytes: TEMPLATE, state: state(), readBlob: async () => { throw new Error('image missing'); }, prepare })).rejects.toThrow(/image missing/);
  });
});

describe('completeness + output name', () => {
  it('counts statuses and separates required from optional unresolved slots', () => {
    const c = completeness(state());
    expect(c).toMatchObject({ confirmed: 2, flagged: 1, missing: 1 });
    const total = ATP_SLOTS.length;
    expect(c.confirmed + c.flagged + c.missing + c.unresolvedRequired + c.unresolvedOptional).toBe(total);
    expect(c.unresolvedOptional).toBeGreaterThan(0); // dn_2..8 and google_earth
  });
  it('names the file with the site id and marks incomplete documents', () => {
    const d = new Date(2026, 9, 20, 14, 5);
    expect(outputFileName('31JKB/0197', false, d)).toBe('ATP_31JKB_0197_20261020-1405.docx');
    expect(outputFileName('S1', true, d)).toBe('ATP_S1_20261020-1405_INCOMPLETE.docx');
    expect(outputFileName(undefined, true, d)).toContain('ATP_site_');
  });
});
