/** Browser-only image helpers (decode, resize, JPEG re-encode). Not used in Node tests (those inject fakes). */
import type { PreparedImage } from '../atp/docx/generate';
import type { PreparedForApi } from '../ai/orchestrator';

async function render(blob: Blob, maxEdge: number, quality: number): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(blob); // applies EXIF orientation by default in current browsers
  } catch {
    throw new Error('This file could not be decoded as an image.');
  }
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  const width = Math.max(1, Math.round(bmp.width * scale));
  const height = Math.max(1, Math.round(bmp.height * scale));
  const canvas: OffscreenCanvas | HTMLCanvasElement = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.fillStyle = '#ffffff'; // JPEG has no transparency
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close?.();
  const out: Blob = await new Promise((resolve, reject) => {
    if ('convertToBlob' in canvas) canvas.convertToBlob({ type: 'image/jpeg', quality }).then(resolve, reject);
    else (canvas as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error('JPEG encoding failed.'))), 'image/jpeg', quality);
  });
  return { bytes: new Uint8Array(await out.arrayBuffer()), width, height };
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}

/** Small JPEG for the vision API: only what is needed to recognise the content leaves the device. */
export async function prepareForAnalysis(blob: Blob, maxEdge: number): Promise<PreparedForApi> {
  const r = await render(blob, maxEdge, 0.8);
  return { mimeType: 'image/jpeg', dataBase64: toBase64(r.bytes) };
}

/** Larger JPEG for embedding in the Word document (keeps the .docx a manageable size). */
export async function prepareForDocx(blob: Blob): Promise<PreparedImage> {
  const r = await render(blob, 1600, 0.85);
  return { bytes: r.bytes, mime: 'image/jpeg', width: r.width, height: r.height };
}
