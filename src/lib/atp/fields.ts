import { ATP_FIELDS, type AtpField } from './map';

export interface FieldCheck {
  error?: string;
  warning?: string;
}

/** Accept a decimal comma (common in Indonesia) and store a dot. */
export function normalizeNumeric(raw: string): string {
  return raw.trim().replace(',', '.');
}

const INDONESIA = { lat: [-11.5, 6.5], lon: [94.5, 141.5] } as const;

export function checkField(field: AtpField, rawValue: string): FieldCheck {
  const value = rawValue.trim();
  if (!value) return {};
  switch (field.type) {
    case 'number': {
      const n = Number(normalizeNumeric(value));
      if (!Number.isFinite(n) || !/^-?\d+([.,]\d+)?$/.test(value)) return { error: 'Enter a number (e.g. 30 or 12.5).' };
      if (field.min !== undefined && n < field.min) return { error: `Must be at least ${field.min}.` };
      if (field.max !== undefined && n > field.max) return { error: `Must be at most ${field.max}.` };
      return {};
    }
    case 'longitude':
    case 'latitude': {
      const isLon = field.type === 'longitude';
      const n = Number(normalizeNumeric(value));
      if (!/^-?\d+([.,]\d+)?$/.test(value) || !Number.isFinite(n)) return { error: 'Enter decimal degrees (e.g. 106.80172).' };
      const lim = isLon ? 180 : 90;
      if (Math.abs(n) > lim) return { error: `${isLon ? 'Longitude' : 'Latitude'} must be between -${lim} and ${lim}.` };
      const [lo, hi] = isLon ? INDONESIA.lon : INDONESIA.lat;
      if (n < lo || n > hi) return { warning: 'This is outside Indonesia. Double-check the sign and digits.' };
      return {};
    }
    case 'yesno':
      return value === 'yes' || value === 'no' ? {} : { error: 'Choose Yes or No.' };
    default:
      return {};
  }
}

export interface FieldsReport {
  /** Required fields that are empty. */
  missing: string[];
  errors: Record<string, string>;
  warnings: Record<string, string>;
}

export function validateFields(values: Record<string, string>, fields: AtpField[] = ATP_FIELDS): FieldsReport {
  const r: FieldsReport = { missing: [], errors: {}, warnings: {} };
  for (const f of fields) {
    const v = (values[f.id] ?? '').trim();
    if (!v) {
      if (f.required) r.missing.push(f.id);
      continue;
    }
    const c = checkField(f, v);
    if (c.error) r.errors[f.id] = c.error;
    if (c.warning) r.warnings[f.id] = c.warning;
  }
  return r;
}

/** Values as the generator expects them (numbers normalised). Invalid values are dropped so they surface as missing, never silently written. */
export function valuesForDocument(values: Record<string, string>, fields: AtpField[] = ATP_FIELDS): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = (values[f.id] ?? '').trim();
    if (!v || checkField(f, v).error) continue;
    out[f.id] = f.type === 'number' || f.type === 'longitude' || f.type === 'latitude' ? normalizeNumeric(v) : v;
  }
  return out;
}
