import JSZip from 'jszip';
import type { AtpTemplateMap, CellRef, Expect } from '../map';
import { NS, descendants, elementChildren, kids, normLabel, parseXml, textOf } from './xml';

export interface OpenTemplate {
  zip: JSZip;
  doc: Document;
  body: Element;
  /** Top-level tables in the body, in order (index 0 = "table 1"). */
  tables: Element[];
  bodyChildren: Element[];
}

export async function openTemplate(bytes: Uint8Array | ArrayBuffer): Promise<OpenTemplate> {
  const zip = await JSZip.loadAsync(bytes);
  const entry = zip.file('word/document.xml');
  if (!entry) throw new Error('This file is not a Word document (word/document.xml not found).');
  const doc = parseXml(await entry.async('string'));
  const body = kids(doc.documentElement, 'body', NS.w)[0];
  if (!body) throw new Error('Word document has no body.');
  const bodyChildren = elementChildren(body);
  const tables = bodyChildren.filter((c) => c.localName === 'tbl');
  return { zip, doc, body, tables, bodyChildren };
}

export function getRow(tpl: Pick<OpenTemplate, 'tables'>, table: number, row: number): Element | undefined {
  const tbl = tpl.tables[table - 1];
  return tbl ? kids(tbl, 'tr', NS.w)[row] : undefined;
}
export function getCell(tpl: Pick<OpenTemplate, 'tables'>, ref: CellRef): Element | undefined {
  const row = getRow(tpl, ref.table, ref.row);
  return row ? kids(row, 'tc', NS.w)[ref.cell] : undefined;
}

export interface TemplateIssue {
  severity: 'error' | 'warning';
  where: string;
  message: string;
}

function checkExpect(tpl: OpenTemplate, owner: string, e: Expect, issues: TemplateIssue[]): void {
  const cell = getCell(tpl, e);
  const where = `${owner} (table ${e.table}, row ${e.row}, cell ${e.cell})`;
  if (!cell) {
    issues.push({ severity: 'error', where, message: 'Expected label cell does not exist in this template.' });
    return;
  }
  const found = textOf(cell);
  if (normLabel(found) !== normLabel(e.text)) {
    issues.push({ severity: 'error', where, message: `Expected label "${e.text}" but found "${found}".` });
  }
}

/**
 * Verifies the supplied Word file has the structure this mapping was written for.
 * Any 'error' means generation must NOT proceed: writing into an unverified
 * location could put evidence under the wrong heading.
 */
export function validateTemplate(tpl: OpenTemplate, map: AtpTemplateMap): TemplateIssue[] {
  const issues: TemplateIssue[] = [];

  for (const s of map.slots) {
    const cell = getCell(tpl, s.location);
    if (!cell) {
      issues.push({ severity: 'error', where: `slot ${s.id}`, message: 'Target cell does not exist in this template.' });
      continue;
    }
    for (const e of s.expect) checkExpect(tpl, `slot ${s.id}`, e, issues);
  }
  for (const w of map.cellWrites) {
    if (!getCell(tpl, w)) issues.push({ severity: 'error', where: `field cell ${w.id}`, message: 'Target cell does not exist in this template.' });
    for (const e of w.expect) checkExpect(tpl, `field cell ${w.id}`, e, issues);
  }

  // Guard against template changes that ADD picture cells the mapping does not know about:
  // their example photos would silently ship inside the generated document.
  const mapped = new Set<Element>();
  for (const s of map.slots) {
    const c = getCell(tpl, s.location);
    if (c) mapped.add(c);
  }
  for (const w of map.cellWrites) {
    const c = getCell(tpl, w);
    if (c) mapped.add(c);
  }
  const boundaryIdx = findBoundaryIndex(tpl, map.template.outOfScope.boundaryText);
  const inScope = boundaryIdx >= 0 ? tpl.bodyChildren.slice(0, boundaryIdx) : tpl.bodyChildren;
  const unmappedByCell = new Map<string, number>();
  for (const child of inScope) {
    for (const d of descendants(child, 'drawing', NS.w)) {
      let n: Node | null = d.parentNode;
      while (n && (n as Element).localName !== 'tc') n = n.parentNode;
      if (n && mapped.has(n as Element)) continue;
      const where = n ? describeCell(tpl, n as Element) : 'a position outside any table';
      unmappedByCell.set(where, (unmappedByCell.get(where) ?? 0) + 1);
    }
  }
  for (const [where, count] of unmappedByCell) {
    issues.push({
      severity: 'error',
      where: `unmapped picture (${where})`,
      message: `This template has ${count} picture(s) here that the mapping does not know about. Generating would carry their example photo(s) into your document. The mapping must be updated for this template version.`,
    });
  }

  const rules = map.template.outOfScope;
  const idx = findBoundaryIndex(tpl, rules.boundaryText);
  if (idx < 0) {
    issues.push({ severity: 'error', where: 'scope boundary', message: `Could not find the paragraph "${rules.boundaryText}". Cannot determine where the in-scope part ends.` });
  } else if (idx !== rules.expectedBoundaryBodyIndex) {
    issues.push({ severity: 'warning', where: 'scope boundary', message: `Boundary paragraph is at body index ${idx}, expected ${rules.expectedBoundaryBodyIndex}. The template layout differs slightly from the mapped one.` });
  }
  return issues;
}

export function findBoundaryIndex(tpl: Pick<OpenTemplate, 'bodyChildren'>, boundaryText: string): number {
  const needle = boundaryText.toLowerCase();
  return tpl.bodyChildren.findIndex((c) => c.localName === 'p' && textOf(c).toLowerCase().includes(needle));
}

export function drawingsIn(cell: Element): Element[] {
  return descendants(cell, 'drawing', NS.w);
}

/** Human-readable position of a cell: "table 5, row 7, cell 0". */
export function describeCell(tpl: Pick<OpenTemplate, 'tables'>, tc: Element): string {
  const tr = tc.parentNode as Element | null;
  const tbl = tr?.parentNode as Element | null;
  const t = tbl ? tpl.tables.indexOf(tbl) : -1;
  if (!tr || t < 0) return 'a nested table or an unrecognised position';
  return `table ${t + 1}, row ${kids(tbl as Element, 'tr', NS.w).indexOf(tr)}, cell ${kids(tr, 'tc', NS.w).indexOf(tc)}`;
}
