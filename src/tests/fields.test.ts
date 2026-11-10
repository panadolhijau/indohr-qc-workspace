import { describe, it, expect } from 'vitest';
import { checkField, validateFields, valuesForDocument, normalizeNumeric } from '../lib/atp/fields';
import { fieldById, ATP_FIELDS } from '../lib/atp/map';

const f = (id: string) => fieldById(id)!;

describe('field validation', () => {
  it('models antenna values as separate per-sector fields (not one free-text blob)', () => {
    for (const s of [1, 2, 3]) {
      expect(fieldById(`azimuth_s${s}`)).toBeTruthy();
      expect(fieldById(`height_s${s}`)).toBeTruthy();
      expect(fieldById(`mechanical_s${s}`)).toBeTruthy();
      expect(fieldById(`obstacle_s${s}`)?.type).toBe('yesno');
    }
  });
  it('validates azimuth range and numeric format', () => {
    expect(checkField(f('azimuth_s1'), '100').error).toBeUndefined();
    expect(checkField(f('azimuth_s1'), '361').error).toBeTruthy();
    expect(checkField(f('azimuth_s1'), '-1').error).toBeTruthy();
    expect(checkField(f('azimuth_s1'), '10 deg').error).toBeTruthy();
  });
  it('accepts a decimal comma and normalises it', () => {
    expect(checkField(f('height_s1'), '12,5').error).toBeUndefined();
    expect(normalizeNumeric(' 12,5 ')).toBe('12.5');
  });
  it('validates coordinates and warns when outside Indonesia', () => {
    expect(checkField(f('longitude'), '106.80172')).toEqual({});
    expect(checkField(f('latitude'), '-6.19574')).toEqual({});
    expect(checkField(f('latitude'), '91').error).toBeTruthy();
    expect(checkField(f('longitude'), '181').error).toBeTruthy();
    expect(checkField(f('latitude'), '6.19574').warning).toBeUndefined();
    expect(checkField(f('latitude'), '50').warning).toBeTruthy();
    expect(checkField(f('longitude'), '1.06').warning).toBeTruthy();
    expect(checkField(f('longitude'), 'abc').error).toBeTruthy();
  });
  it('yes/no must be an explicit choice', () => {
    expect(checkField(f('obstacle_s1'), 'maybe').error).toBeTruthy();
    expect(checkField(f('obstacle_s1'), 'no')).toEqual({});
  });
  it('reports missing required fields and never invents values', () => {
    const r = validateFields({});
    expect(r.missing).toHaveLength(ATP_FIELDS.filter((x) => x.required).length);
    expect(valuesForDocument({})).toEqual({});
  });
  it('drops invalid values so they surface as missing instead of being written', () => {
    expect(valuesForDocument({ azimuth_s1: '999', azimuth_s2: '12,5', siteId: ' S1 ' })).toEqual({ azimuth_s2: '12.5', siteId: 'S1' });
  });
});
