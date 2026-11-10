import type { InventoryEntry } from '../types';

function esc(v: string): string {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}
/** CSV of file names, kinds and sizes only (no image or document contents). */
export function buildInventoryCsv(entries: InventoryEntry[]): string {
  return ['path,kind,size_bytes', ...entries.map((e) => [e.path, e.kind, String(e.size)].map(esc).join(','))].join('\n');
}
export function downloadInventoryCsv(entries: InventoryEntry[], archiveName: string): void {
  const url = URL.createObjectURL(new Blob([buildInventoryCsv(entries)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `file-list_${archiveName.replace(/\.[^.]+$/, '')}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
