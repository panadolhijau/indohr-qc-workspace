/**
 * Builds fixtures/sample-evidence.zip: a SMALL, fully synthetic archive for testing the upload/review/generate
 * workflow. It contains coloured test patterns only. No Nokia/IndoHR evidence, no real photos.
 *
 * Run: npm run fixture
 *
 * IMPORTANT: the AI will (correctly) describe these as patterns / "unclear", not as towers or BBUs. Use this ZIP to
 * test the WORKFLOW (upload, inventory, manual selection, confirm, fields, Word generation). To test AI quality, put
 * a handful of your own real photos in a separate ZIP.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import JSZip from 'jszip';

const T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const o = Buffer.alloc(12 + data.length); o.writeUInt32BE(data.length, 0); o.write(type, 4, 'latin1'); Buffer.from(data).copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + data.length)), 8 + data.length); return o; };

function png(w, h, rgb, label) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const band = Math.floor((x + y) / 24) % 2 ? 36 : 0;
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = Math.min(255, rgb[0] + band); raw[o + 1] = Math.min(255, rgb[1] + band); raw[o + 2] = Math.min(255, rgb[2] + band);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const zip = new JSZip();
const files = [
  // generic NDPD-style names (no hint about content)
  ['1.1_1_1.png', 640, 880, [170, 60, 60]],
  ['1.1_1_2.png', 640, 880, [60, 120, 170]],
  ['1.2_2_1.png', 880, 640, [60, 160, 90]],
  ['IMG_0123.png', 880, 640, [150, 120, 40]],
  ['IMG_0124.png', 640, 880, [110, 70, 150]],
  ['IMG_0125.png', 880, 640, [40, 140, 140]],
  ['2.3_4_1.png', 700, 700, [180, 100, 140]],
  ['2.3_4_2.png', 700, 700, [90, 90, 90]],
  // a file whose NAME is misleading (the v0.2 incident): not a tower
  ['Photos/tower_training_card.png', 856, 540, [200, 200, 70]],
  // typo in name
  ['Photos/Grouding_sektor1.png', 880, 640, [70, 70, 170]],
  ['Photos/BBU_front_closed.png', 640, 880, [160, 160, 160]],
];
for (const [name, w, h, rgb] of files) zip.file(name, png(w, h, rgb, name));
zip.file('Docs/notes.txt', 'Synthetic fixture. Not real evidence.');
mkdirSync('fixtures', { recursive: true });
writeFileSync('fixtures/sample-evidence.zip', await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
console.log(`wrote fixtures/sample-evidence.zip (${files.length} images + 1 text file)`);
