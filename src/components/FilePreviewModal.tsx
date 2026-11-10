import type JSZip from 'jszip';
import { FileWarning } from 'lucide-react';
import type { InventoryEntry } from '../types';
import { useEntryPreview } from '../lib/zip/useEntryPreview';
import { useImageDimensions, isUnusuallySmall } from '../lib/zip/useImageDimensions';
import { formatBytes } from '../lib/utils';
import { Modal } from './Modal';
import { Badge } from './Badge';

export function FilePreviewModal({ zip, entry, onClose }: { zip: JSZip | undefined; entry: InventoryEntry; onClose: () => void }) {
  const previewable = entry.kind === 'image' || entry.kind === 'pdf';
  const { url, loading, error } = useEntryPreview(zip, entry, previewable);
  const dimensions = useImageDimensions(entry.kind === 'image' ? url : undefined);
  const tooSmall = isUnusuallySmall(dimensions);

  return (
    <Modal title={entry.name} onClose={onClose}>
      <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-tertiary)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span>
          {entry.path} &middot; {formatBytes(entry.size)}
          {dimensions && <> &middot; {dimensions.width} &times; {dimensions.height} px</>}
        </span>
        {tooSmall && <Badge tone="warning">Unusually small</Badge>}
      </div>

      {!previewable ? (
        <div
          style={{
            display: 'flex',
            gap: 10,
            alignItems: 'flex-start',
            padding: 16,
            background: 'var(--surface-sunken)',
            borderRadius: 6,
            fontSize: 12.5,
            color: 'var(--text-secondary)',
          }}
        >
          <FileWarning size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            Preview is not implemented for <strong>.{entry.extension || 'this'}</strong> files in this release. The
            file is still correctly inventoried -- nothing was discarded. Spreadsheet (.xlsx) content parsing was
            deliberately left out of this MVP; see README "Known limitations".
          </div>
        </div>
      ) : loading ? (
        <div style={{ padding: 40, textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>
          Loading preview...
        </div>
      ) : error ? (
        <div style={{ padding: 20, fontSize: 13, color: 'var(--danger)' }}>Could not load this file: {error}</div>
      ) : entry.kind === 'image' ? (
        <img src={url} alt={entry.name} style={{ maxWidth: '100%', maxHeight: '70vh', display: 'block', margin: '0 auto' }} />
      ) : (
        <iframe
          src={url}
          title={entry.name}
          style={{ width: '100%', height: '70vh', border: '1px solid var(--border)', borderRadius: 6 }}
        />
      )}
    </Modal>
  );
}
