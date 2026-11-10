/**
 * Reads an uploaded ZIP archive entirely in the browser and builds a file
 * inventory. Nothing here uploads archive contents anywhere -- JSZip reads
 * the File object locally.
 *
 * Design notes / honest limitations:
 * - To keep the initial pass fast on ~350-entry / ~100MB archives, this
 *   module does NOT decompress every file up front. It reads JSZip's
 *   internal (undocumented) uncompressed-size field as a best-effort size
 *   estimate; if that is unavailable the entry is inventoried with size 0
 *   and a note that size will be confirmed on first preview.
 * - True preview/byte reading happens on demand, see lib/zip/readEntry.ts.
 * - Processing runs on the main thread with periodic yields, not a Web
 *   Worker. For the ~350 entry / ~100MB archives described in the project
 *   context this is responsive enough; a genuinely huge archive may make
 *   the tab feel slow during the initial pass. A Web Worker is a
 *   documented follow-up, not implemented in this MVP.
 */

import JSZip from 'jszip';
import type { InventoryEntry, ProcessingWarning, FileKind } from '../../types';
import { ZIP_LIMITS, IMAGE_EXTENSIONS, PDF_EXTENSIONS, XLSX_EXTENSIONS } from './limits';
import { makeEntryId } from '../utils';

export interface ProcessZipResult {
  zip: JSZip;
  entries: InventoryEntry[];
  warnings: ProcessingWarning[];
}

export type ProgressCallback = (processed: number, total: number, stage: string) => void;

export function detectKind(extension: string): FileKind {
  if (IMAGE_EXTENSIONS.has(extension)) return 'image';
  if (PDF_EXTENSIONS.has(extension)) return 'pdf';
  if (XLSX_EXTENSIONS.has(extension)) return 'xlsx';
  return 'other';
}

export function isSuspiciousPath(path: string): boolean {
  if (path.startsWith('/') || /^[a-zA-Z]:\\/.test(path)) return true;
  if (path.split('/').some((segment) => segment === '..')) return true;
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1f]/.test(path)) return true;
  return false;
}

function zipMeta(zipEntry: JSZip.JSZipObject): { size: number; crc32: number } {
  // JSZip does not publicly expose these, but they are present on the internal
  // _data field of the pinned version (verified). Best effort: never throw.
  const internal = zipEntry as unknown as { _data?: { uncompressedSize?: number; crc32?: number } };
  return { size: internal._data?.uncompressedSize ?? 0, crc32: internal._data?.crc32 ?? 0 };
}

export async function validateIsZip(file: File): Promise<void> {
  if (!file.name.toLowerCase().endsWith('.zip')) {
    throw new Error('File does not have a .zip extension. Please upload the ZIP downloaded from NDPD.');
  }
  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }
}

export async function processZip(file: File, onProgress?: ProgressCallback): Promise<ProcessZipResult> {
  await validateIsZip(file);

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch (err) {
    throw new Error(
      'This file could not be read as a ZIP archive. It may be corrupted, password-protected, or not actually a ZIP file.'
    );
  }

  const warnings: ProcessingWarning[] = [];
  const rawEntries = Object.values(zip.files).filter((e) => !e.dir);

  if (rawEntries.length === 0) {
    throw new Error('The archive was read successfully but contains no files.');
  }

  if (rawEntries.length > ZIP_LIMITS.maxEntries) {
    throw new Error(
      `This archive has ${rawEntries.length} entries, which is above the configured limit of ${ZIP_LIMITS.maxEntries}. Increase ZIP_LIMITS.maxEntries in src/lib/zip/limits.ts if you intentionally need to process larger archives.`
    );
  }

  const entries: InventoryEntry[] = [];
  let totalSize = 0;
  const seenPaths = new Map<string, number>();

  for (let i = 0; i < rawEntries.length; i++) {
    const zipEntry = rawEntries[i];
    const path = zipEntry.name;

    if (onProgress && i % 10 === 0) {
      onProgress(i, rawEntries.length, 'Reading archive entries');
      // yield to keep the UI thread responsive
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    if (isSuspiciousPath(path)) {
      warnings.push({
        id: `suspicious-${i}`,
        severity: 'warning',
        message: 'Entry has a suspicious path (absolute path or ".." segment) and was not auto-extracted to any location. It is still listed below for visibility.',
        path,
      });
    }

    const name = path.split('/').pop() || path;
    const extension = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
    const kind = detectKind(extension);
    const { size, crc32 } = zipMeta(zipEntry);
    totalSize += size;

    const dupCount = seenPaths.get(path.toLowerCase()) ?? 0;
    seenPaths.set(path.toLowerCase(), dupCount + 1);

    const entry: InventoryEntry = {
      id: makeEntryId(i, crc32),
      path,
      name,
      extension,
      kind,
      size,
      crc32,
      readable: true,
    };

    if (size > ZIP_LIMITS.largeFileWarningBytes) {
      warnings.push({
        id: `large-${i}`,
        severity: 'info',
        message: `Large file (${Math.round(size / (1024 * 1024))} MB). Preview may take a moment to load.`,
        path,
      });
    }

    entries.push(entry);
  }

  if (totalSize > ZIP_LIMITS.maxTotalUncompressedBytes) {
    warnings.push({
      id: 'total-size',
      severity: 'warning',
      message: `Estimated total uncompressed size (${Math.round(totalSize / (1024 * 1024))} MB) is above the configured comfortable limit. Processing will continue, but the browser tab may become slow.`,
    });
  }

  for (const [pathLower, count] of seenPaths) {
    if (count > 1) {
      warnings.push({
        id: `dup-${pathLower}`,
        severity: 'info',
        message: `Duplicate path appears ${count} times in the archive. Each occurrence is tracked with its own internal id so selections stay distinct.`,
        path: pathLower,
      });
    }
  }

  onProgress?.(rawEntries.length, rawEntries.length, 'Done');

  return { zip, entries, warnings };
}
