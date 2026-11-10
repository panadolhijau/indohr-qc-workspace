import type { InventoryEntry } from '../../types';
import { sha256Hex } from './sha256';

/**
 * Content fingerprint of an archive: SHA-256 over the sorted list of
 * (path, size, CRC32) from the ZIP directory. Two archives with the same
 * name, size and entry count but different contents get different
 * fingerprints, and an identical re-download gets the same one.
 */
export function archiveFingerprint(entries: Pick<InventoryEntry, 'path' | 'size' | 'crc32'>[]): string {
  const manifest = entries
    .map((e) => `${e.path}\u0000${e.size}\u0000${e.crc32 >>> 0}`)
    .sort()
    .join('\n');
  return sha256Hex(manifest).slice(0, 40);
}
