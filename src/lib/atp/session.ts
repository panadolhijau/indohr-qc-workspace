import type { AtpTemplateMap } from './map';
import { ATP_MAP } from './map';
import { generateAtpDocx, type GenerateReport, type PreparedImage, type SlotOutcome } from './docx/generate';
import { valuesForDocument } from './fields';
import type { ReviewState } from '../review/model';
import { safeFilePart } from '../utils';

export interface Completeness {
  confirmed: number;
  flagged: number;
  missing: number;
  unresolvedRequired: number;
  unresolvedOptional: number;
}

export function completeness(state: ReviewState, map: AtpTemplateMap = ATP_MAP): Completeness {
  const c: Completeness = { confirmed: 0, flagged: 0, missing: 0, unresolvedRequired: 0, unresolvedOptional: 0 };
  for (const s of map.slots) {
    const d = state.decisions[s.id];
    if (d?.status === 'confirmed') c.confirmed++;
    else if (d?.status === 'flagged') c.flagged++;
    else if (d?.status === 'missing') c.missing++;
    else if (s.required) c.unresolvedRequired++;
    else c.unresolvedOptional++;
  }
  return c;
}

export function outputFileName(siteId: string | undefined, incomplete: boolean, now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `ATP_${safeFilePart(siteId || 'site')}_${stamp}${incomplete ? '_INCOMPLETE' : ''}.docx`;
}

export interface BuildOptions {
  templateBytes: Uint8Array | ArrayBuffer;
  state: ReviewState;
  readBlob: (entryId: string) => Promise<Blob>;
  prepare: (blob: Blob) => Promise<PreparedImage>;
  map?: AtpTemplateMap;
}

/** Turns the operator's explicit decisions into a Word file. Only 'confirmed' decisions ever become pictures. */
export async function buildAtpDocument(o: BuildOptions): Promise<{ bytes: Uint8Array; report: GenerateReport }> {
  const map = o.map ?? ATP_MAP;
  const prepared = new Map<string, PreparedImage>(); // same image used twice shares one media part
  const slots: Record<string, SlotOutcome> = {};
  for (const s of map.slots) {
    const d = o.state.decisions[s.id];
    if (!d) {
      slots[s.id] = { status: 'unresolved' };
    } else if (d.status === 'confirmed' && d.entryId) {
      let img = prepared.get(d.entryId);
      if (!img) {
        img = await o.prepare(await o.readBlob(d.entryId));
        prepared.set(d.entryId, img);
      }
      slots[s.id] = { status: 'confirmed', image: img };
    } else if (d.status === 'flagged') {
      slots[s.id] = { status: 'flagged', note: d.note };
    } else if (d.status === 'missing') {
      slots[s.id] = { status: 'missing', note: d.note };
    } else {
      slots[s.id] = { status: 'unresolved' };
    }
  }
  return generateAtpDocx({ templateBytes: o.templateBytes, map, fields: valuesForDocument(o.state.fields, map.fields), slots });
}
