// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import JSZip from 'jszip';
import { ATP_MAP } from '../lib/atp/map';
import { generateAtpDocx, TemplateMismatchError, type PreparedImage, type SlotOutcome } from '../lib/atp/docx/generate';
import { getCell, openTemplate, validateTemplate } from '../lib/atp/docx/template';
import { NS, descendants, textOf, kids } from '../lib/atp/docx/xml';
import { makePng } from './helpers/png';

const TEMPLATE = readFileSync(resolve(__dirname, '../../templates/SA_ATP_TEMPLATE_SITE_ID_SITE_NAME_PER_15_OKTOBER_2026.docx'));
const img = (w: number, h: number, c: [number, number, number], seed = 0): PreparedImage => ({ bytes: makePng(w, h, c, seed), mime: 'image/png', width: w, height: h });

const FIELDS: Record<string, string> = {
  siteId: 'TEST_SITE_001', siteName: 'SYNTHETIC SITE NAME', region: 'TEST REGION', siteAddress: 'Jl. Contoh No. 1\nKota Uji',
  longitude: '106.1', latitude: '-6.2', btsType: 'TEST BTS', sow: 'TEST SOW', poNumber: 'PO.TEST.001, PO.TEST.002', band: 'n50', detailSow: 'TEST DETAIL',
  height_s1: '30', height_s2: '31', height_s3: '32', azimuth_s1: '10', azimuth_s2: '130', azimuth_s3: '250', mechanical_s1: '2', mechanical_s2: '3', mechanical_s3: '4',
  obstacle_s1: 'no', obstacle_s2: 'yes', obstacle_s3: 'no',
};

let result: Awaited<ReturnType<typeof generateAtpDocx>>;
let outZip: JSZip;
let tower: PreparedImage;
let az2: PreparedImage;

beforeAll(async () => {
  tower = img(600, 800, [200, 30, 30]);
  az2 = img(900, 500, [30, 30, 200], 1);
  const slots: Record<string, SlotOutcome> = {
    site_photo_tower: { status: 'confirmed', image: tower },
    azimuth_s2: { status: 'confirmed', image: az2 },
    dn_1: { status: 'confirmed', image: img(1000, 600, [20, 120, 20]) },
    dn_2: { status: 'confirmed', image: img(1000, 400, [20, 140, 20], 1) },
    bbu_cabinet: { status: 'missing', note: 'not photographed' },
    gps_1: { status: 'flagged', note: 'blurry' },
  };
  result = await generateAtpDocx({ templateBytes: TEMPLATE, map: ATP_MAP, fields: FIELDS, slots });
  outZip = await JSZip.loadAsync(result.bytes);
}, 120_000);

describe('template validation', () => {
  it('the supplied template matches the mapping with no errors', async () => {
    const tpl = await openTemplate(TEMPLATE);
    const issues = validateTemplate(tpl, ATP_MAP);
    expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('refuses to generate (and reports why) when a label does not match', async () => {
    const broken = structuredClone(ATP_MAP);
    broken.slots.find((s) => s.id === 'site_photo_tower')!.expect[0].text = 'Totally Different Heading';
    await expect(generateAtpDocx({ templateBytes: TEMPLATE, map: broken, fields: FIELDS, slots: {} })).rejects.toBeInstanceOf(TemplateMismatchError);
  });
});

describe('generated document', () => {
  it('is a valid package that can be re-opened', async () => {
    const tpl = await openTemplate(result.bytes);
    expect(tpl.tables.length).toBeGreaterThan(20);
    expect(outZip.file('word/document.xml')).toBeTruthy();
  });

  it('writes operator metadata into the mapped cells (cover + header + composed antenna values)', async () => {
    const tpl = await openTemplate(result.bytes);
    expect(textOf(getCell(tpl, { table: 1, row: 0, cell: 2 })!)).toBe('TEST_SITE_001');
    expect(textOf(getCell(tpl, { table: 5, row: 0, cell: 2 })!)).toBe('TEST_SITE_001');
    expect(textOf(getCell(tpl, { table: 1, row: 4, cell: 2 })!)).toBe('106.1 / -6.2');
    expect(textOf(getCell(tpl, { table: 4, row: 2, cell: 1 })!)).toBe('30 / 31 / 32');
    expect(textOf(getCell(tpl, { table: 4, row: 3, cell: 1 })!)).toBe('10/130/250');
    expect(textOf(getCell(tpl, { table: 4, row: 4, cell: 1 })!)).toBe('2° / 3° / 4°');
    expect(textOf(getCell(tpl, { table: 8, row: 5, cell: 1 })!)).toBe('YES');
  });

  it('replaces the Word mail-merge field in the PO cell with plain text', async () => {
    const tpl = await openTemplate(result.bytes);
    const cell = getCell(tpl, { table: 1, row: 7, cell: 2 })!;
    expect(textOf(cell)).toBe('PO.TEST.001, PO.TEST.002');
    expect(descendants(cell, 'instrText', NS.w)).toHaveLength(0);
    expect(descendants(cell, 'fldChar', NS.w)).toHaveLength(0);
  });

  it('inserts a confirmed image at its mapped cell, byte-for-byte, and fits it inside the cell', async () => {
    const tpl = await openTemplate(result.bytes);
    const cell = getCell(tpl, { table: 5, row: 7, cell: 0 })!;
    const draws = descendants(cell, 'drawing', NS.w);
    expect(draws).toHaveLength(1);
    const rId = descendants(draws[0], 'blip', NS.a)[0].getAttributeNS(NS.r, 'embed')!;
    const rels = await outZip.file('word/_rels/document.xml.rels')!.async('string');
    const target = new RegExp(`Id="${rId}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="${rId}"`).exec(rels)!;
    const path = 'word/' + (target[1] ?? target[2]);
    const bytes = await outZip.file(path)!.async('uint8array');
    expect(Buffer.from(bytes).equals(Buffer.from(tower.bytes))).toBe(true);
    const ext = descendants(draws[0], 'extent', NS.wp)[0];
    const cx = Number(ext.getAttribute('cx'));
    const cy = Number(ext.getAttribute('cy'));
    expect(cx / cy).toBeCloseTo(600 / 800, 2); // aspect ratio preserved
    expect(cx).toBeLessThanOrEqual(5_000_000);
  });

  it('puts a different image into a different slot (azimuth sector 2) and not into sector 1 or 3', async () => {
    const tpl = await openTemplate(result.bytes);
    const s1 = getCell(tpl, { table: 21, row: 1, cell: 0 })!;
    const s2 = getCell(tpl, { table: 21, row: 1, cell: 1 })!;
    expect(descendants(s2, 'drawing', NS.w)).toHaveLength(1);
    expect(textOf(s1)).toContain('[NOT PROVIDED');
    expect(descendants(s1, 'drawing', NS.w)).toHaveLength(0);
  });

  it('marks missing / flagged evidence visibly and never fills it with a picture', async () => {
    const tpl = await openTemplate(result.bytes);
    const missing = getCell(tpl, { table: 6, row: 3, cell: 0 })!;
    expect(textOf(missing)).toContain('[MISSING EVIDENCE');
    expect(textOf(missing)).toContain('not photographed');
    expect(descendants(missing, 'drawing', NS.w)).toHaveLength(0);
    const flagged = getCell(tpl, { table: 33, row: 0, cell: 0 })!;
    expect(textOf(flagged)).toContain('[FLAGGED FOR REVIEW');
    expect(descendants(flagged, 'drawing', NS.w)).toHaveLength(0);
  });

  it('builds the Delivery Note stack from exactly the images the operator confirmed', async () => {
    const tpl = await openTemplate(result.bytes);
    const dn = getCell(tpl, { table: 4, row: 7, cell: 0 })!;
    expect(descendants(dn, 'drawing', NS.w)).toHaveLength(2); // template example had 5
  });

  it('removes example-site data from the whole package (no leakage)', async () => {
    const names = Object.keys(outZip.files).filter((n) => /\.(xml|rels)$/.test(n));
    for (const n of names) {
      const text = await outZip.file(n)!.async('string');
      for (const marker of ATP_MAP.template.exampleDataMarkers) expect(text, `${marker} in ${n}`).not.toContain(marker);
    }
    expect(Object.keys(outZip.files).some((n) => /^docProps\/thumbnail/i.test(n))).toBe(false);
  });

  it('does not contain or modify the out-of-scope checklist section', async () => {
    const xml = await outZip.file('word/document.xml')!.async('string');
    expect(xml).not.toMatch(/SITE ACCEPTANCE DOCUMENT CHECKLIST/i);
    expect(xml).not.toContain('VSWR');
    const tpl = await openTemplate(result.bytes);
    const toc = tpl.tables[2];
    const rows = kids(toc, 'tr', NS.w).map((r) => textOf(r));
    expect(rows.some((t) => t.includes('Site Location'))).toBe(true);
    expect(rows.some((t) => /VSWR|Capture Integration|Serial Number/.test(t))).toBe(false);
  });

  it('keeps the section properties (header with logos) for the kept pages', async () => {
    const tpl = await openTemplate(result.bytes);
    const last = tpl.bodyChildren[tpl.bodyChildren.length - 1];
    expect(last.localName).toBe('sectPr');
    expect(descendants(last, 'headerReference', NS.w).length).toBeGreaterThan(0);
  });

  it('ships only media that is actually referenced (example photos are pruned)', async () => {
    const media = Object.keys(outZip.files).filter((n) => n.startsWith('word/media/') && !outZip.files[n].dir);
    const rels = Object.keys(outZip.files).filter((n) => /^word\/_rels\/.*\.rels$/.test(n));
    let all = '';
    for (const r of rels) all += await outZip.file(r)!.async('string');
    // exact expectation: unique header logos (kept) + the 4 inserted evidence images, nothing else
    const logoTargets = new Set<string>();
    for (const h of rels.filter((r) => /header\d+\.xml\.rels$/.test(r))) {
      for (const m of (await outZip.file(h)!.async('string')).matchAll(/Target="(media\/[^"]+)"/g)) logoTargets.add(m[1]);
    }
    expect(logoTargets.size).toBeGreaterThan(0);
    expect(media.length).toBe(logoTargets.size + 4);
    for (const m of media) expect(all, m).toContain(m.replace('word/', ''));
    expect(media.filter((m) => m.includes('qc_evidence'))).toHaveLength(4);
    expect(result.report.prunedMedia).toBeGreaterThan(50); // template had 82 media files
    expect(result.report.prunedMedia).toBeGreaterThan(50);
  });

  it('reports what happened', () => {
    expect(result.report.inserted.sort()).toEqual(['azimuth_s2', 'dn_1', 'dn_2', 'site_photo_tower']);
    expect(result.report.placeholders.some((p) => p.slotId === 'bbu_cabinet' && p.reason === 'missing')).toBe(true);
    expect(result.report.placeholders.some((p) => p.slotId === 'gps_1' && p.reason === 'flagged')).toBe(true);
    expect(result.report.missingFields).toEqual([]);
  });

  it('writes [NOT PROVIDED] for a missing required field instead of inventing a value', async () => {
    const r = await generateAtpDocx({ templateBytes: TEMPLATE, map: ATP_MAP, fields: { ...FIELDS, region: '' }, slots: {} });
    const tpl = await openTemplate(r.bytes);
    expect(textOf(getCell(tpl, { table: 1, row: 2, cell: 2 })!)).toBe('[NOT PROVIDED]');
    expect(r.report.missingFields).toContain('region');
  });
});
