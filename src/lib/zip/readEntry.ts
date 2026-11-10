/**
 * On-demand reading of a single archive entry's bytes, used to generate
 * image/PDF previews only when the operator actually looks at them. This
 * is what "Create image previews on demand where practical" means in
 * practice: we do not decompress all 300+ files up front.
 */

import JSZip from 'jszip';

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  pdf: 'application/pdf',
};

export async function readEntryBlob(zip: JSZip, path: string, extension: string): Promise<Blob> {
  const zipEntry = zip.file(path);
  if (!zipEntry) {
    throw new Error(`File not found in archive: ${path}`);
  }
  const mime = MIME_BY_EXTENSION[extension] ?? 'application/octet-stream';
  const data = await zipEntry.async('blob');
  // JSZip returns a generic Blob; retag it with the right mime type so
  // <img>/<iframe> and object URLs behave correctly.
  return new Blob([data], { type: mime });
}

export async function readImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Image could not be decoded.'));
    img.src = url;
  });
}
