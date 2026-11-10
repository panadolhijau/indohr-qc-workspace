import JSZip from 'jszip';
import type { AtpSlot, AtpTemplateMap, CellValue, CellWrite } from '../map';
import { drawingsIn, findBoundaryIndex, getCell, getRow, openTemplate, validateTemplate, type OpenTemplate } from './template';
import { NS, attrW, createW, descendants, elementChildren, firstKid, kids, parseXml, removeNode, serializeXml, textOf } from './xml';

export interface PreparedImage {
  bytes: Uint8Array;
  mime: 'image/jpeg' | 'image/png';
  width: number;
  height: number;
}
export type SlotOutcome =
  | { status: 'confirmed'; image: PreparedImage }
  | { status: 'flagged'; note?: string }
  | { status: 'missing'; note?: string }
  | { status: 'unresolved' };

export interface GenerateInput {
  templateBytes: Uint8Array | ArrayBuffer;
  map: AtpTemplateMap;
  /** Raw operator-entered field values keyed by field id (already validated by the UI). */
  fields: Record<string, string>;
  /** Outcome per slot id. Slots not listed are treated as unresolved. */
  slots: Record<string, SlotOutcome>;
}
export interface GenerateReport {
  inserted: string[];
  placeholders: { slotId: string; reason: 'unresolved' | 'flagged' | 'missing' }[];
  missingFields: string[];
  prunedMedia: number;
  warnings: string[];
}
export interface GenerateResult {
  bytes: Uint8Array;
  report: GenerateReport;
}
export class TemplateMismatchError extends Error {
  constructor(public issues: { where: string; message: string }[]) {
    super(`The Word template does not match the expected ATP structure (${issues.length} problem${issues.length === 1 ? '' : 's'}). Nothing was generated.`);
  }
}

const EMU_PER_DXA = 635;
const RED = 'C00000';

// ---------------------------------------------------------------- text cells

function findRunPr(cell: Element): Element | undefined {
  for (const r of descendants(cell, 'r', NS.w)) {
    if (descendants(r, 't', NS.w).length > 0) return firstKid(r, 'rPr', NS.w);
  }
  const any = descendants(cell, 'r', NS.w)[0];
  return any ? firstKid(any, 'rPr', NS.w) : undefined;
}

function makeRun(doc: Document, text: string, basePr: Element | undefined, red: boolean): Element {
  const r = createW(doc, 'r');
  let rPr = basePr ? (basePr.cloneNode(true) as Element) : createW(doc, 'rPr');
  if (red) {
    for (const c of kids(rPr, 'color', NS.w)) removeNode(c);
    const color = createW(doc, 'color');
    color.setAttributeNS(NS.w, 'w:val', RED);
    rPr.appendChild(color);
    if (!kids(rPr, 'b', NS.w).length) rPr.insertBefore(createW(doc, 'b'), rPr.firstChild);
  }
  if (rPr.firstChild) r.appendChild(rPr);
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    if (i > 0) r.appendChild(createW(doc, 'br'));
    const t = createW(doc, 't');
    t.setAttribute('xml:space', 'preserve');
    t.appendChild(doc.createTextNode(line));
    r.appendChild(t);
  });
  return r;
}

/** Replace all text in a cell with `text`, keeping the first paragraph's properties and the first text run's formatting. */
export function setCellText(doc: Document, cell: Element, text: string, placeholder = false): void {
  const paras = kids(cell, 'p', NS.w);
  const basePr = findRunPr(cell);
  let first = paras[0];
  if (!first) {
    first = createW(doc, 'p');
    cell.appendChild(first);
  }
  for (const p of paras.slice(1)) {
    if (descendants(p, 'drawing', NS.w).length === 0) removeNode(p);
  }
  for (const c of elementChildren(first)) if (c.localName !== 'pPr') removeNode(c);
  first.appendChild(makeRun(doc, text, basePr, placeholder));
}

function composeValue(v: CellValue, fields: Record<string, string>): { text: string; missing: string[] } {
  const clean = (s: string | undefined) => (s ?? '').trim();
  if ('field' in v) {
    const raw = clean(fields[v.field]);
    return { text: v.upper ? raw.toUpperCase() : raw, missing: raw ? [] : [v.field] };
  }
  const parts = v.join.fields.map((f) => clean(fields[f]));
  const missing = v.join.fields.filter((_, i) => !parts[i]);
  if (missing.length) return { text: '', missing };
  return { text: parts.map((p) => `${p}${v.join.suffix}`).join(v.join.sep), missing: [] };
}

// ---------------------------------------------------------------- images

function inlineDrawings(cell: Element): Element[] {
  return drawingsIn(cell).filter((d) => firstKid(d, 'inline', NS.wp));
}
function runOf(drawing: Element): Element {
  return drawing.parentNode as Element; // <w:r>
}

function extentOf(drawing: Element): { cx: number; cy: number } {
  const ext = descendants(drawing, 'extent', NS.wp)[0];
  return { cx: Number(ext?.getAttribute('cx')) || 2_520_000, cy: Number(ext?.getAttribute('cy')) || 3_240_000 };
}

export function cellWidthEmu(cell: Element): number {
  const tcPr = firstKid(cell, 'tcPr', NS.w);
  const tcW = tcPr ? firstKid(tcPr, 'tcW', NS.w) : undefined;
  const dxa = tcW ? Number(attrW(tcW, 'w')) : NaN;
  return (Number.isFinite(dxa) && dxa > 0 ? dxa : 4000) * EMU_PER_DXA;
}

/**
 * Fit an image into the footprint the template reserved for it, preserving
 * aspect ratio and never exceeding the cell's usable width.
 * If the photo's orientation differs from the reserved box, the box is
 * transposed so a landscape photo in a portrait slot (or vice versa) keeps a
 * similar visual size.
 */
export function fitImage(img: { width: number; height: number }, box: { cx: number; cy: number }, maxWidth: number, maxHeight: number): { cx: number; cy: number } {
  let bw = box.cx;
  let bh = box.cy;
  const boxPortrait = bh > bw;
  const imgPortrait = img.height > img.width;
  if (boxPortrait !== imgPortrait) [bw, bh] = [bh, bw];
  bw = Math.min(bw, maxWidth);
  bh = Math.min(bh, maxHeight);
  const scale = Math.min(bw / img.width, bh / img.height);
  return { cx: Math.max(1, Math.round(img.width * scale)), cy: Math.max(1, Math.round(img.height * scale)) };
}

interface MediaCtx {
  zip: JSZip;
  relsDoc: Document;
  nextId: number;
  nextDocPrId: number;
  added: Map<PreparedImage, string>;
}

function addMedia(ctx: MediaCtx, img: PreparedImage): string {
  const hit = ctx.added.get(img);
  if (hit) return hit;
  const n = ctx.nextId++;
  const ext = img.mime === 'image/png' ? 'png' : 'jpeg';
  const path = `word/media/qc_evidence_${n}.${ext}`;
  ctx.zip.file(path, img.bytes, { compression: 'STORE', binary: true });
  const rId = `rIdQc${n}`;
  const rel = ctx.relsDoc.createElementNS(NS.rel, 'Relationship');
  rel.setAttribute('Id', rId);
  rel.setAttribute('Type', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image');
  rel.setAttribute('Target', `media/qc_evidence_${n}.${ext}`);
  ctx.relsDoc.documentElement.appendChild(rel);
  ctx.added.set(img, rId);
  return rId;
}

function setPicture(drawing: Element, rId: string, size: { cx: number; cy: number }, descr: string, ctx: MediaCtx, fresh: boolean): void {
  const ext = descendants(drawing, 'extent', NS.wp)[0];
  if (ext) {
    ext.setAttribute('cx', String(size.cx));
    ext.setAttribute('cy', String(size.cy));
  }
  for (const e of descendants(drawing, 'effectExtent', NS.wp)) {
    for (const a of ['l', 't', 'r', 'b']) e.setAttribute(a, '0');
  }
  for (const a of descendants(drawing, 'ext', NS.a)) {
    if (a.hasAttribute('cx') && a.hasAttribute('cy')) {
      a.setAttribute('cx', String(size.cx));
      a.setAttribute('cy', String(size.cy));
    }
  }
  for (const s of descendants(drawing, 'srcRect', NS.a)) removeNode(s); // template crop must not apply to a new photo
  for (const b of descendants(drawing, 'blip', NS.a)) {
    b.setAttributeNS(NS.r, 'r:embed', rId);
    b.removeAttributeNS(NS.r, 'link');
  }
  const docPr = descendants(drawing, 'docPr', NS.wp)[0];
  if (docPr) {
    if (fresh) docPr.setAttribute('id', String(ctx.nextDocPrId++));
    docPr.setAttribute('name', 'QC evidence');
    docPr.setAttribute('descr', descr);
    docPr.removeAttribute('title');
  }
  for (const c of descendants(drawing, 'cNvPr', NS.pic)) {
    c.setAttribute('name', 'QC evidence');
    c.setAttribute('descr', descr);
  }
}

function placeholderRun(doc: Document, text: string): Element {
  const r = createW(doc, 'r');
  const pr = createW(doc, 'rPr');
  pr.appendChild(createW(doc, 'b'));
  const color = createW(doc, 'color');
  color.setAttributeNS(NS.w, 'w:val', RED);
  pr.appendChild(color);
  const sz = createW(doc, 'sz');
  sz.setAttributeNS(NS.w, 'w:val', '18');
  pr.appendChild(sz);
  r.appendChild(pr);
  const t = createW(doc, 't');
  t.setAttribute('xml:space', 'preserve');
  t.appendChild(doc.createTextNode(text));
  r.appendChild(t);
  return r;
}

function placeholderText(slot: AtpSlot, outcome: SlotOutcome | undefined): { text: string; reason: 'unresolved' | 'flagged' | 'missing' } {
  if (outcome?.status === 'missing') return { reason: 'missing', text: `[MISSING EVIDENCE: ${slot.label}${outcome.note ? ` - ${outcome.note}` : ''}]` };
  if (outcome?.status === 'flagged') return { reason: 'flagged', text: `[FLAGGED FOR REVIEW, NOT CONFIRMED: ${slot.label}${outcome.note ? ` - ${outcome.note}` : ''}]` };
  return { reason: 'unresolved', text: `[NOT PROVIDED: ${slot.label}]` };
}

// ---------------------------------------------------------------- main

export async function generateAtpDocx(input: GenerateInput): Promise<GenerateResult> {
  const { map } = input;
  const tpl: OpenTemplate = await openTemplate(input.templateBytes);
  const problems = validateTemplate(tpl, map).filter((i) => i.severity === 'error');
  if (problems.length) throw new TemplateMismatchError(problems);

  const { zip, doc, body } = tpl;
  const report: GenerateReport = { inserted: [], placeholders: [], missingFields: [], prunedMedia: 0, warnings: [] };

  // --- media / relationships context
  const relsPath = 'word/_rels/document.xml.rels';
  const relsDoc = parseXml(await zip.file(relsPath)!.async('string'));
  const maxDocPr = Math.max(0, ...descendants(doc.documentElement, 'docPr', NS.wp).map((d) => Number(d.getAttribute('id')) || 0));
  const ctx: MediaCtx = { zip, relsDoc, nextId: 1, nextDocPrId: maxDocPr + 1000, added: new Map() };

  // --- donor picture run (cloned when a slot needs more pictures than the template had)
  let donorRun: Element | undefined;
  for (const d of descendants(body, 'drawing', NS.w)) {
    if (firstKid(d, 'inline', NS.wp)) {
      donorRun = runOf(d).cloneNode(true) as Element;
      break;
    }
  }

  // --- capture section properties to re-apply as the final sectPr (see outOfScope notes)
  const rules = map.template.outOfScope;
  const boundary = findBoundaryIndex(tpl, rules.boundaryText);
  let keptSectPr: Element | undefined;
  {
    const candidate = tpl.bodyChildren[rules.keepSectPrFromBodyIndex];
    const fromPPr = candidate?.localName === 'p' ? firstKid(firstKid(candidate, 'pPr', NS.w) ?? candidate, 'sectPr', NS.w) : undefined;
    if (fromPPr) keptSectPr = fromPPr.cloneNode(true) as Element;
    else {
      for (let i = boundary; i < tpl.bodyChildren.length; i++) {
        const c = tpl.bodyChildren[i];
        const sp = c.localName === 'p' ? firstKid(firstKid(c, 'pPr', NS.w) ?? c, 'sectPr', NS.w) : undefined;
        if (sp) {
          keptSectPr = sp.cloneNode(true) as Element;
          report.warnings.push('Section properties were taken from the first section break after the boundary (template layout differs from the mapped one).');
          break;
        }
      }
    }
  }

  // --- 1. text fields
  for (const w of map.cellWrites as CellWrite[]) {
    const cell = getCell(tpl, w)!;
    const { text, missing } = composeValue(w.value, input.fields);
    if (missing.length) {
      report.missingFields.push(...missing.filter((m) => !report.missingFields.includes(m)));
      setCellText(doc, cell, '[NOT PROVIDED]', true);
    } else {
      setCellText(doc, cell, text, false);
    }
  }

  // --- 2. photo slots, grouped by target cell
  const byCell = new Map<Element, AtpSlot[]>();
  for (const s of map.slots) {
    const cell = getCell(tpl, s.location)!;
    byCell.set(cell, [...(byCell.get(cell) ?? []), s]);
  }

  for (const [cell, slots] of byCell) {
    const isStack = slots.some((s) => s.mode === 'stack');
    const cellW = cellWidthEmu(cell);
    const usableW = Math.max(900_000, cellW - 2 * 108 * EMU_PER_DXA);

    if (isStack) {
      applyStack(doc, cell, slots, input.slots, usableW, ctx, donorRun, report);
    } else {
      applyFixed(doc, cell, slots, input.slots, usableW, ctx, donorRun, report);
    }
    // Template example leftovers: anchored pictures and stray typed text (e.g. an example serial number) in picture cells.
    for (const d of drawingsIn(cell)) if (firstKid(d, 'anchor', NS.wp)) removeNode(runOf(d));
    stripStrayText(cell);
  }

  // --- 3. out-of-scope: table-of-contents rows, then truncate body at the boundary
  const toc = tpl.tables[rules.toc.table - 1];
  if (toc) {
    for (const tr of kids(toc, 'tr', NS.w)) {
      const t = textOf(tr);
      if (rules.toc.removeRowsStartingWith.some((p) => t.startsWith(p))) removeNode(tr);
    }
  }
  const children = elementChildren(body);
  for (let i = children.length - 1; i >= boundary; i--) removeNode(children[i]);
  if (keptSectPr) body.appendChild(keptSectPr);
  else report.warnings.push('No section properties found after the boundary; the final section settings of the template were dropped.');

  // --- 4. write document.xml, relationships, prune unreferenced media, drop thumbnail
  zip.file('word/document.xml', serializeXml(doc));
  zip.file(relsPath, serializeXml(relsDoc));
  await ensureContentTypes(zip);
  report.prunedMedia = await pruneUnreferencedMedia(zip);
  await dropThumbnail(zip);

  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return { bytes, report };
}

function applyFixed(doc: Document, cell: Element, slots: AtpSlot[], outcomes: Record<string, SlotOutcome>, usableW: number, ctx: MediaCtx, donor: Element | undefined, report: GenerateReport): void {
  const maxIdx = Math.max(...slots.map((s) => s.imageIndex));
  // Make sure enough picture runs exist (template variants may have fewer).
  let draws = inlineDrawings(cell);
  while (draws.length <= maxIdx && donor) {
    const p = kids(cell, 'p', NS.w).slice(-1)[0] ?? cell.appendChild(createW(doc, 'p'));
    p.appendChild(donor.cloneNode(true));
    draws = inlineDrawings(cell);
  }
  // Extra pictures beyond mapped positions are example leftovers.
  draws.slice(maxIdx + 1).forEach((d) => removeNode(runOf(d)));
  const perRow = slots.length > 1 ? slots.length : 1; // pictures side by side in one cell share its width
  for (const s of slots) {
    const d = draws[s.imageIndex];
    if (!d) continue;
    const outcome = outcomes[s.id];
    if (outcome?.status === 'confirmed') {
      const box = extentOf(d);
      const size = fitImage(outcome.image, box, Math.floor(usableW / perRow) - 60_000, 4_320_000 * 2.9);
      setPicture(d, addMedia(ctx, outcome.image), size, `Evidence photo: ${s.label}`, ctx, false);
      report.inserted.push(s.id);
    } else {
      const { text, reason } = placeholderText(s, outcome);
      runOf(d).parentNode!.replaceChild(placeholderRun(doc, text), runOf(d));
      report.placeholders.push({ slotId: s.id, reason });
    }
  }
}

function applyStack(doc: Document, cell: Element, slots: AtpSlot[], outcomes: Record<string, SlotOutcome>, usableW: number, ctx: MediaCtx, donor: Element | undefined, report: GenerateReport): void {
  const ordered = [...slots].sort((a, b) => a.imageIndex - b.imageIndex);
  const filled = ordered.filter((s) => outcomes[s.id]?.status === 'confirmed');
  const draws = inlineDrawings(cell);
  const paras = kids(cell, 'p', NS.w);
  const lastPara = (draws.length ? (runOf(draws[draws.length - 1]).parentNode as Element) : paras[paras.length - 1]) ?? cell.appendChild(createW(doc, 'p'));

  if (filled.length === 0) {
    for (const d of draws) removePictureParagraph(cell, d);
    const needsMarker = ordered.some((s) => s.required || outcomes[s.id]?.status === 'missing' || outcomes[s.id]?.status === 'flagged');
    if (!needsMarker) return; // optional area left empty: nothing to mark
    const p = kids(cell, 'p', NS.w)[0] ?? cell.appendChild(createW(doc, 'p'));
    const first = ordered[0];
    const worst = ordered.map((s) => placeholderText(s, outcomes[s.id])).sort((a) => (a.reason === 'missing' ? -1 : 1))[0];
    p.appendChild(placeholderRun(doc, worst.text));
    report.placeholders.push({ slotId: first.id, reason: worst.reason });
    for (const s of ordered.slice(1)) report.placeholders.push({ slotId: s.id, reason: 'unresolved' });
    return;
  }

  let anchorPara = lastPara;
  filled.forEach((s, i) => {
    const outcome = outcomes[s.id] as Extract<SlotOutcome, { status: 'confirmed' }>;
    let d = draws[i];
    if (!d) {
      if (!donor) return;
      const np = createW(doc, 'p');
      const pPr = firstKid(anchorPara, 'pPr', NS.w);
      if (pPr) np.appendChild(pPr.cloneNode(true));
      np.appendChild(donor.cloneNode(true));
      anchorPara.parentNode!.insertBefore(np, anchorPara.nextSibling);
      anchorPara = np;
      d = descendants(np, 'drawing', NS.w)[0];
      setPicture(d, addMedia(ctx, outcome.image), fitImage(outcome.image, { cx: usableW, cy: 3_600_000 }, usableW, 7_900_000), `Evidence image: ${s.label}`, ctx, true);
    } else {
      const box = extentOf(d);
      setPicture(d, addMedia(ctx, outcome.image), fitImage(outcome.image, { cx: Math.max(box.cx, usableW * 0.8), cy: box.cy }, usableW, 7_900_000), `Evidence image: ${s.label}`, ctx, false);
    }
    report.inserted.push(s.id);
  });
  // Template example pictures beyond what the operator supplied are example data: remove them (no placeholder: DN is a flowing stack).
  draws.slice(filled.length).forEach((d) => removePictureParagraph(cell, d));
  for (const s of ordered) {
    if (outcomes[s.id]?.status !== 'confirmed') {
      const o = outcomes[s.id];
      if (s.required || o?.status === 'missing' || o?.status === 'flagged') report.placeholders.push({ slotId: s.id, reason: o?.status === 'missing' ? 'missing' : o?.status === 'flagged' ? 'flagged' : 'unresolved' });
    }
  }
}

function removePictureParagraph(cell: Element, drawing: Element): void {
  const run = runOf(drawing);
  const p = run.parentNode as Element;
  removeNode(run);
  const hasContent = elementChildren(p).some((c) => c.localName !== 'pPr');
  if (!hasContent && kids(cell, 'p', NS.w).length > 1) removeNode(p);
}

/** Remove typed text left over from the example in picture cells. */
function stripStrayText(cell: Element): void {
  for (const p of kids(cell, 'p', NS.w)) {
    for (const r of kids(p, 'r', NS.w)) {
      const hasPicture = descendants(r, 'drawing', NS.w).length > 0;
      const isPlaceholder = descendants(r, 't', NS.w).map((t) => t.textContent ?? '').join('').startsWith('[');
      if (!hasPicture && !isPlaceholder && descendants(r, 't', NS.w).length > 0) removeNode(r);
    }
  }
}

async function ensureContentTypes(zip: JSZip): Promise<void> {
  const f = zip.file('[Content_Types].xml')!;
  const doc = parseXml(await f.async('string'));
  const root = doc.documentElement;
  const have = new Set(kids(root, 'Default').map((d) => (d.getAttribute('Extension') ?? '').toLowerCase()));
  for (const [ext, type] of [['jpeg', 'image/jpeg'], ['png', 'image/png']] as const) {
    if (!have.has(ext)) {
      const d = doc.createElementNS(NS.ct, 'Default');
      d.setAttribute('Extension', ext);
      d.setAttribute('ContentType', type);
      root.insertBefore(d, root.firstChild);
    }
  }
  zip.file('[Content_Types].xml', serializeXml(doc));
}

/** Delete image relationships no longer referenced by document.xml, then media files no rels file points to. Prevents example photos from shipping hidden in the package. */
async function pruneUnreferencedMedia(zip: JSZip): Promise<number> {
  const docXml = await zip.file('word/document.xml')!.async('string');
  const used = new Set<string>();
  for (const m of docXml.matchAll(/r:(?:embed|link|id|pict)="([^"]+)"/g)) used.add(m[1]);

  const relsPath = 'word/_rels/document.xml.rels';
  const relsDoc = parseXml(await zip.file(relsPath)!.async('string'));
  for (const rel of kids(relsDoc.documentElement, 'Relationship')) {
    const type = rel.getAttribute('Type') ?? '';
    if (type.endsWith('/image') && !used.has(rel.getAttribute('Id') ?? '')) removeNode(rel);
  }
  zip.file(relsPath, serializeXml(relsDoc));

  const referenced = new Set<string>();
  for (const name of Object.keys(zip.files)) {
    if (!/^word\/_rels\/.*\.rels$/.test(name)) continue;
    const d = parseXml(await zip.file(name)!.async('string'));
    for (const rel of kids(d.documentElement, 'Relationship')) {
      const target = rel.getAttribute('Target') ?? '';
      if (rel.getAttribute('TargetMode') !== 'External') referenced.add(`word/${target.replace(/^\.?\//, '')}`);
    }
  }
  let pruned = 0;
  for (const name of Object.keys(zip.files)) {
    // Skip the folder entry itself: JSZip.remove() on a folder deletes everything inside it.
    if (zip.files[name].dir) continue;
    if (zip.files[name].dir) continue; // never remove folder entries: JSZip would delete everything inside
    if (name.startsWith('word/media/') && !referenced.has(name)) {
      zip.remove(name);
      pruned++;
    }
  }
  return pruned;
}

/** The package thumbnail is a picture of page 1 of the EXAMPLE (site ID etc.) and would leak it. */
async function dropThumbnail(zip: JSZip): Promise<void> {
  for (const name of Object.keys(zip.files)) if (/^docProps\/thumbnail\./i.test(name)) zip.remove(name);
  const relsFile = zip.file('_rels/.rels');
  if (!relsFile) return;
  const d = parseXml(await relsFile.async('string'));
  for (const rel of kids(d.documentElement, 'Relationship')) if ((rel.getAttribute('Type') ?? '').endsWith('/thumbnail')) removeNode(rel);
  zip.file('_rels/.rels', serializeXml(d));
}

export { openTemplate, validateTemplate, getRow };
