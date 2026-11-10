/**
 * Configurable safety limits for archive processing. These are sensible
 * defaults for the kind of evidence packages described in the project
 * context (roughly 350 entries / ~100MB uncompressed), not a guarantee
 * that any ZIP of any size will work smoothly. Raise them if your
 * archives are consistently larger, but understand that very large
 * archives may make the browser tab slow or unresponsive since this
 * release processes files on the main thread (see README "Known
 * limitations").
 */
export const ZIP_LIMITS = {
  /** Reject archives with more entries than this. */
  maxEntries: 3000,
  /** Reject archives whose total uncompressed size exceeds this (bytes). */
  maxTotalUncompressedBytes: 800 * 1024 * 1024, // 800 MB
  /** Warn (but still process) if a single file exceeds this (bytes). */
  largeFileWarningBytes: 40 * 1024 * 1024, // 40 MB
};

/** Extensions treated as previewable images. */
export const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp']);
export const PDF_EXTENSIONS = new Set(['pdf']);
export const XLSX_EXTENSIONS = new Set(['xlsx', 'xls', 'xlsm']);
