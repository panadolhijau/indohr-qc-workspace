import { useMemo, useState } from 'react';
import type JSZip from 'jszip';
import { Search, Image as ImageIcon, FileText, Sheet, File as FileIcon, Download } from 'lucide-react';
import type { FileKind, InventoryEntry } from '../../types';
import type { AiRecordMap } from '../../lib/ai/records';
import { formatBytes } from '../../lib/utils';
import { downloadInventoryCsv } from '../../lib/exportInventory';
import { Badge } from '../../components/Badge';
import { EmptyState } from '../../components/EmptyState';
import { FilePreviewModal } from '../../components/FilePreviewModal';

type Filter = 'all' | FileKind | 'warnings' | 'ai-failed' | 'not-analysed';
const ICON: Record<FileKind, JSX.Element> = { image: <ImageIcon size={14} />, pdf: <FileText size={14} />, xlsx: <Sheet size={14} />, other: <FileIcon size={14} /> };

export function InventoryView({ zip, entries, warningPaths, archiveName, records }: { zip: JSZip | undefined; entries: InventoryEntry[]; warningPaths: Set<string>; archiveName: string; records: AiRecordMap }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [preview, setPreview] = useState<InventoryEntry | undefined>();

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter === 'warnings' && !warningPaths.has(e.path)) return false;
      if (filter === 'ai-failed' && records[e.id]?.status !== 'failed') return false;
      if (filter === 'not-analysed' && !(e.kind === 'image' && !records[e.id])) return false;
      if (['image', 'pdf', 'xlsx', 'other'].includes(filter) && e.kind !== filter) return false;
      return !q || e.path.toLowerCase().includes(q);
    });
  }, [entries, query, filter, warningPaths, records]);

  const count = (k: Filter) => entries.filter((e) => (k === 'all' ? true : k === 'warnings' ? warningPaths.has(e.path) : k === 'ai-failed' ? records[e.id]?.status === 'failed' : k === 'not-analysed' ? e.kind === 'image' && !records[e.id] : e.kind === k)).length;
  const chip = (k: Filter, label: string) => (
    <button key={k} className="btn btn-sm" onClick={() => setFilter(k)} style={filter === k ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}>
      {label} ({count(k)})
    </button>
  );

  return (
    <div>
      <div className="filters-bar">
        <div style={{ position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: 9, top: 9, color: 'var(--text-tertiary)' }} />
          <input className="text-input" style={{ paddingLeft: 28, width: 260 }} placeholder="Search by file name or path" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {chip('all', 'All')}
        {chip('image', 'Images')}
        {chip('pdf', 'PDFs')}
        {chip('xlsx', 'Spreadsheets')}
        {chip('other', 'Other')}
        {chip('not-analysed', 'Not analysed')}
        {chip('ai-failed', 'AI failed')}
        {chip('warnings', 'Warnings')}
        <button className="btn btn-sm" style={{ marginLeft: 'auto' }} title="File names, kinds and sizes only" onClick={() => downloadInventoryCsv(entries, archiveName)}>
          <Download size={13} /> Export file list (CSV)
        </button>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No files match" description="Try another search or filter." />
      ) : (
        <div className="panel" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '8px 14px', fontSize: 11.5, color: 'var(--text-tertiary)', borderBottom: '1px solid var(--border)' }}>Click a row to preview the file.</div>
          <div style={{ maxHeight: 'calc(100vh - 290px)', overflowY: 'auto' }}>
            <table className="data-table">
              <thead><tr><th style={{ width: 28 }} /><th>Path</th><th style={{ width: 80 }}>Size</th><th style={{ width: 280 }}>AI view of the image</th><th style={{ width: 80 }} /></tr></thead>
              <tbody>
                {rows.map((e) => {
                  const r = records[e.id];
                  return (
                    <tr key={e.id} onClick={() => setPreview(e)} style={{ cursor: 'pointer' }}>
                      <td style={{ color: 'var(--text-tertiary)' }}>{ICON[e.kind]}</td>
                      <td className="mono" title={e.path}>{e.path}</td>
                      <td>{formatBytes(e.size)}</td>
                      <td>
                        {e.kind !== 'image' ? <span style={{ color: 'var(--text-tertiary)' }}>n/a</span> : !r ? <Badge tone="neutral">Not analysed</Badge> : r.status === 'failed' ? <Badge tone="danger">AI failed</Badge> : <span title={r.analysis.description}>{r.analysis.categories[0] ? <Badge tone="accent">{r.analysis.categories[0].category.replace(/_/g, ' ')} {r.analysis.categories[0].score.toFixed(2)}</Badge> : <Badge tone="neutral">unclear</Badge>}</span>}
                      </td>
                      <td>{warningPaths.has(e.path) && <Badge tone="warning">Warning</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {preview && <FilePreviewModal zip={zip} entry={preview} onClose={() => setPreview(undefined)} />}
    </div>
  );
}
