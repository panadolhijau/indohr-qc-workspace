/** Core archive types for IndoHR QC Workspace v0.3. */

export type FileKind = 'image' | 'pdf' | 'xlsx' | 'other';
export type WarningSeverity = 'info' | 'warning' | 'error';

export interface ProcessingWarning {
  id: string;
  severity: WarningSeverity;
  message: string;
  path?: string;
}

/** One file inside the uploaded ZIP. Review decisions reference entries by `id`, never by file name. */
export interface InventoryEntry {
  /** Unique within an archive; includes the entry's position, so duplicate file names never collide. */
  id: string;
  path: string;
  name: string;
  extension: string;
  kind: FileKind;
  /** Uncompressed size in bytes (from the ZIP directory). */
  size: number;
  /** CRC32 from the ZIP directory (identifies content cheaply; used for caching and archive fingerprint). */
  crc32: number;
  readable: boolean;
}

export interface InventoryStats {
  totalEntries: number;
  images: number;
  pdfs: number;
  xlsx: number;
  other: number;
  warnings: number;
}
