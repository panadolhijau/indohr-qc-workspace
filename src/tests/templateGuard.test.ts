// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ATP_MAP } from '../lib/atp/map';
import { generateAtpDocx, TemplateMismatchError } from '../lib/atp/docx/generate';
import { getCell, openTemplate, validateTemplate } from '../lib/atp/docx/template';
import { formatTemplateReport } from '../lib/atp/templateReport';
import { NS, descendants, serializeXml } from '../lib/atp/docx/xml';

const TEMPLATE = readFileSync(resolve(__dirname, '../../templates/SA_ATP_TEMPLATE_SITE_ID_SITE_NAME_PER_15_OKTOBER_2026.docx'));

/** Simulates Nokia adding a picture cell that the mapping does not know about (an example photo in a new place). */
async function withUnmappedPicture(): Promise<Uint8Array> {
  const tpl = await openTemplate(TEMPLATE);
  const donor = descendants(tpl.body, 'drawing', NS.w)[0].parentNode as Element;
  const cell = getCell(tpl, { table: 3, row: 0, cell: 0 })!; // table of contents: no picture is mapped here
  (descendants(cell, 'p', NS.w)[0] as Element).appendChild(donor.cloneNode(true));
  tpl.zip.file('word/document.xml', serializeXml(tpl.doc));
  return tpl.zip.generateAsync({ type: 'uint8array' });
}

describe('template change guard: unmapped pictures', () => {
  it('the supplied template has no unmapped pictures (no false alarm)', async () => {
    const issues = validateTemplate(await openTemplate(TEMPLATE), ATP_MAP);
    expect(issues.filter((i) => i.where.startsWith('unmapped picture'))).toEqual([]);
  });

  it('a template with a NEW picture cell is rejected, and the message says where', async () => {
    const issues = validateTemplate(await openTemplate(await withUnmappedPicture()), ATP_MAP).filter((i) => i.severity === 'error');
    expect(issues).toHaveLength(1);
    expect(issues[0].where).toBe('unmapped picture (table 3, row 0, cell 0)');
    expect(issues[0].message).toMatch(/example photo/);
  });

  it('generation is refused for such a template, so no example photo can leak into the output', async () => {
    await expect(generateAtpDocx({ templateBytes: await withUnmappedPicture(), map: ATP_MAP, fields: {}, slots: {} })).rejects.toBeInstanceOf(TemplateMismatchError);
  });

  it('a mapped picture cell that simply has fewer pictures than the example is not an error', async () => {
    const tpl = await openTemplate(TEMPLATE);
    const dn = getCell(tpl, { table: 4, row: 7, cell: 0 })!;
    for (const d of descendants(dn, 'drawing', NS.w).slice(1)) d.parentNode!.parentNode!.removeChild(d.parentNode!);
    tpl.zip.file('word/document.xml', serializeXml(tpl.doc));
    const bytes = await tpl.zip.generateAsync({ type: 'uint8array' });
    expect(validateTemplate(await openTemplate(bytes), ATP_MAP).filter((i) => i.severity === 'error')).toEqual([]);
  });
});

describe('template problem report', () => {
  it('lists problems with positions and contains no field values or photos', async () => {
    const issues = validateTemplate(await openTemplate(await withUnmappedPicture()), ATP_MAP);
    const text = formatTemplateReport({ fileName: 'NEW_TEMPLATE.docx', appVersion: '0.3.1', mapVersion: 1, slotCount: ATP_MAP.slots.length, issues, now: new Date('2026-10-30T00:00:00Z') });
    expect(text).toContain('Template file: NEW_TEMPLATE.docx');
    expect(text).toContain('RESULT: 1 problem(s)');
    expect(text).toContain('unmapped picture (table 3, row 0, cell 0)');
    expect(text).toContain('2026-10-30');
  });
  it('says so plainly when everything matches', () => {
    const text = formatTemplateReport({ fileName: 'ok.docx', appVersion: '0.3.1', mapVersion: 1, slotCount: 74, issues: [] });
    expect(text).toContain('RESULT: the template matches the mapping.');
  });
});
