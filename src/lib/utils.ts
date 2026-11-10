export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Stable id for an entry: position + content CRC. Two files with the same name get different ids. */
export function makeEntryId(index: number, crc32: number): string {
  return `e${index}_${(crc32 >>> 0).toString(16)}`;
}

export function safeFilePart(s: string): string {
  return s.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'site';
}
