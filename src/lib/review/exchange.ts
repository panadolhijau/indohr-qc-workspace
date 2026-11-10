/** Export / import of review progress as a JSON file (recovery feature). Imports are validated before anything is applied. */
import { z } from 'zod';
import { slotById, fieldById } from '../atp/map';
import { APP_VERSION, SCHEMA_VERSION } from './persistence';
import type { ReviewState, SlotDecision } from './model';

const DecisionSchema = z.object({
  slotId: z.string().min(1),
  status: z.enum(['confirmed', 'flagged', 'missing']),
  entryId: z.string().min(1).optional(),
  note: z.string().max(500).optional(),
  updatedAt: z.string().min(1),
});

const ExportSchema = z.object({
  kind: z.literal('indohr-qc-review'),
  schema: z.literal(SCHEMA_VERSION),
  appVersion: z.string(),
  exportedAt: z.string(),
  archive: z.object({ fingerprint: z.string().min(8), name: z.string(), entryCount: z.number().int().nonnegative() }),
  decisions: z.array(DecisionSchema),
  fields: z.record(z.string(), z.string()),
});
export type ReviewExportFile = z.infer<typeof ExportSchema>;

export function buildExport(state: ReviewState, archive: { fingerprint: string; name: string; entryCount: number }, now: string): ReviewExportFile {
  return {
    kind: 'indohr-qc-review',
    schema: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: now,
    archive,
    decisions: Object.values(state.decisions),
    fields: state.fields,
  };
}

export type ImportResult = { ok: true; state: ReviewState; exportedAt: string } | { ok: false; error: string };

export function parseImport(text: string, current: { fingerprint: string; entryIds: Set<string> }): ImportResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  // v0.2 files had a different structure and slot ids.
  if (json && typeof json === 'object' && (json as any).formatVersion === 1) {
    return { ok: false, error: 'This is a review file from v0.2. The ATP slot structure changed in v0.3, so it cannot be imported.' };
  }
  const parsed = ExportSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: 'This file is not a v0.3 QC review export (wrong or missing fields).' };
  const f = parsed.data;
  if (f.archive.fingerprint !== current.fingerprint) {
    return { ok: false, error: `This review belongs to a different archive ("${f.archive.name}"). Upload that same ZIP first, then import.` };
  }
  const unknownSlots = f.decisions.filter((d) => !slotById(d.slotId)).map((d) => d.slotId);
  if (unknownSlots.length) return { ok: false, error: `The file refers to unknown ATP slots (${unknownSlots.slice(0, 3).join(', ')}).` };
  const unknownFields = Object.keys(f.fields).filter((k) => !fieldById(k));
  if (unknownFields.length) return { ok: false, error: `The file refers to unknown ATP fields (${unknownFields.slice(0, 3).join(', ')}).` };
  const decisions: Record<string, SlotDecision> = {};
  for (const d of f.decisions) {
    if (d.status === 'confirmed' && !d.entryId) return { ok: false, error: `Decision for ${d.slotId} is "confirmed" but has no image.` };
    if (d.entryId && !current.entryIds.has(d.entryId)) return { ok: false, error: `Decision for ${d.slotId} points to an image that is not in this archive.` };
    decisions[d.slotId] = d;
  }
  return { ok: true, state: { decisions, fields: f.fields }, exportedAt: f.exportedAt };
}
