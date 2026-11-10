import { describe, it, expect } from 'vitest';
import { sha256Hex } from '../lib/archive/sha256';
import { archiveFingerprint } from '../lib/archive/fingerprint';

describe('sha256', () => {
  it('matches known vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('archiveFingerprint', () => {
  const base = [
    { path: 'a/1.jpg', size: 100, crc32: 11 },
    { path: 'a/2.jpg', size: 200, crc32: 22 },
  ];
  it('is stable regardless of entry order', () => {
    expect(archiveFingerprint(base)).toBe(archiveFingerprint([...base].reverse()));
  });
  it('differs when content differs even if name-like facts (count, sizes) are identical', () => {
    const other = [base[0], { ...base[1], crc32: 23 }];
    expect(archiveFingerprint(other)).not.toBe(archiveFingerprint(base));
  });
  it('differs when a path differs', () => {
    expect(archiveFingerprint([{ ...base[0], path: 'b/1.jpg' }, base[1]])).not.toBe(archiveFingerprint(base));
  });
});
