import { describe, it, expect } from 'vitest';
import { makeEntryId, formatBytes, safeFilePart } from '../lib/utils';

describe('utils', () => {
  it('entry ids differ for duplicate file names at different positions', () => {
    expect(makeEntryId(0, 123)).not.toBe(makeEntryId(1, 123));
  });
  it('entry ids are stable', () => {
    expect(makeEntryId(5, 99)).toBe(makeEntryId(5, 99));
  });
  it('formats bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
  });
  it('makes file-name-safe parts', () => {
    expect(safeFilePart('31JKB/0197 Site*')).toBe('31JKB_0197_Site');
    expect(safeFilePart('***')).toBe('site');
  });
});
