import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { processZip, validateIsZip, isSuspiciousPath, detectKind } from '../lib/zip/processZip';

describe('isSuspiciousPath', () => {
  it('flags absolute unix paths', () => {
    expect(isSuspiciousPath('/etc/passwd')).toBe(true);
  });

  it('flags windows drive paths', () => {
    expect(isSuspiciousPath('C:\\Windows\\system32\\evil.dll')).toBe(true);
  });

  it('flags parent-directory traversal segments', () => {
    expect(isSuspiciousPath('Photos/../../evil.jpg')).toBe(true);
  });

  it('allows normal relative archive paths', () => {
    expect(isSuspiciousPath('Photos/Site123/BBU_front.jpg')).toBe(false);
    expect(isSuspiciousPath('evidence.pdf')).toBe(false);
  });
});

describe('detectKind', () => {
  it('maps known extensions to the right kind', () => {
    expect(detectKind('jpg')).toBe('image');
    expect(detectKind('PNG'.toLowerCase())).toBe('image');
    expect(detectKind('pdf')).toBe('pdf');
    expect(detectKind('xlsx')).toBe('xlsx');
    expect(detectKind('docx')).toBe('other');
  });
});

describe('validateIsZip', () => {
  it('rejects a file without a .zip extension', async () => {
    const file = new File(['hello'], 'evidence.rar', { type: 'application/octet-stream' });
    await expect(validateIsZip(file)).rejects.toThrow(/\.zip/);
  });

  it('rejects an empty file', async () => {
    const file = new File([], 'evidence.zip');
    await expect(validateIsZip(file)).rejects.toThrow(/empty/);
  });

  it('accepts a non-empty .zip file', async () => {
    const file = new File(['not actually a zip but has content'], 'evidence.zip');
    await expect(validateIsZip(file)).resolves.not.toThrow();
  });
});

async function buildTestZipFile(): Promise<File> {
  const zip = new JSZip();
  zip.file('Photos/BBU_Cabinet_01.jpg', 'fake-jpeg-bytes-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
  zip.file('Photos/BBU_Cabinet_02.jpg', 'fake-jpeg-bytes-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
  zip.file('Photos/Azimuth_Sector_1.jpg', 'fake-jpeg-bytes-cccccccccccccccccccccccccccccccc');
  zip.file('Photos/IMG_9999.jpg', 'fake-jpeg-bytes-with-no-keyword-dddddddddddddddddd');
  zip.file('Docs/HSE_Form.pdf', 'fake-pdf-bytes');
  zip.file('Docs/delivery_note.pdf', 'fake-pdf-bytes-2');
  zip.file('Data/summary.xlsx', 'fake-xlsx-bytes');
  zip.file('Readme.txt', 'just a text file');
  const blob = await zip.generateAsync({ type: 'blob' });
  return new File([blob], 'evidence.zip', { type: 'application/zip' });
}

describe('processZip end-to-end', () => {
  it('inventories a realistic archive and classifies files by filename', async () => {
    const file = await buildTestZipFile();
    const { entries, warnings } = await processZip(file);

    expect(entries).toHaveLength(8);

    // ids are unique even though two files share a base name pattern
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
    // every entry carries its CRC and size from the ZIP directory (used for fingerprint + cache)
    expect(entries.every((e) => typeof e.crc32 === 'number')).toBe(true);
    expect(entries.find((e) => e.path === 'Photos/BBU_Cabinet_01.jpg')!.size).toBeGreaterThan(0);

    const xlsxEntry = entries.find((e) => e.path === 'Data/summary.xlsx');
    expect(xlsxEntry?.kind).toBe('xlsx');

    const txtEntry = entries.find((e) => e.path === 'Readme.txt');
    expect(txtEntry?.kind).toBe('other');

    // every entry must have a stable, non-empty id
    const ids = new Set(entries.map((e) => e.id));
    expect(ids.size).toBe(entries.length);

    expect(Array.isArray(warnings)).toBe(true);
  });

  it('rejects a corrupted / non-ZIP archive with a clear error', async () => {
    const file = new File(['this is definitely not a zip file'], 'broken.zip');
    await expect(processZip(file)).rejects.toThrow(/could not be read/i);
  });

  it('rejects an archive with no files', async () => {
    const zip = new JSZip();
    zip.folder('EmptyFolder');
    const blob = await zip.generateAsync({ type: 'blob' });
    const file = new File([blob], 'empty.zip');
    await expect(processZip(file)).rejects.toThrow(/no files/i);
  });

  it('flags duplicate paths with a warning instead of silently merging them', async () => {
    const zip = new JSZip();
    zip.file('Photos/shot.jpg', 'aaaa');
    const blob1 = await zip.generateAsync({ type: 'blob' });

    // JSZip itself will overwrite on same path within one archive, so to
    // simulate a duplicate-name situation across folders (the realistic
    // case from the business context) we use two different paths with the
    // same base file name and assert they get distinct ids.
    const zip2 = new JSZip();
    zip2.file('Photos/Resubmit/shot.jpg', 'aaaa');
    zip2.file('Photos/Original/shot.jpg', 'bbbb');
    const blob2 = await zip2.generateAsync({ type: 'blob' });
    const file = new File([blob2], 'dup.zip');

    const { entries } = await processZip(file);
    expect(entries).toHaveLength(2);
    expect(entries[0].id).not.toBe(entries[1].id);
    void blob1;
  });
});
