import { useRef, useState } from 'react';
import { Download, Upload, Trash2 } from 'lucide-react';
import type { ReviewAction, ReviewState } from '../../lib/review/model';
import { buildExport, parseImport } from '../../lib/review/exchange';
import { deleteSavedReview } from '../../lib/review/persistence';
import { nowIso } from '../../lib/utils';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface Props {
  state: ReviewState;
  dispatch: (a: ReviewAction) => void;
  archive: { fingerprint: string; name: string; entryCount: number };
  entryIds: Set<string>;
  onDeleteSaved: () => void;
}

export function RecoveryTab({ state, dispatch, archive, entryIds, onDeleteSaved }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<ReturnType<typeof parseImport> | null>(null);

  function doExport() {
    const data = buildExport(state, archive, nowIso());
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qc-review_${archive.name.replace(/\.[^.]+$/, '')}_${archive.fingerprint.slice(0, 8)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function onFile(file: File) {
    setError(null);
    const result = parseImport(await file.text(), { fingerprint: archive.fingerprint, entryIds });
    if (!result.ok) setError(result.error);
    else setPending(result);
  }

  return (
    <div style={{ maxWidth: 720 }}>
      <div className="panel panel-padded" style={{ marginBottom: 16 }}>
        <div className="section-heading">Recovery: save and restore your review</div>
        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: -4 }}>
          Your progress is auto-saved in <strong>this browser only</strong>. Nothing is backed up to a server and nothing syncs between computers. A review file is a safety copy for this exact ZIP. It is not the deliverable; the Word file (Finalize tab) is.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={doExport}><Download size={14} /> Export review file</button>
          <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={14} /> Import review file</button>
          <input ref={fileRef} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
        </div>
        {error && <div className="notice notice-danger" role="alert" style={{ marginTop: 12 }}><div>{error}</div></div>}
      </div>

      <div className="panel panel-padded">
        <div className="section-heading">Saved copy in this browser</div>
        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: -4 }}>You can delete the saved copy for this archive. This does not change what is on screen.</p>
        <button className="btn btn-danger-outline" onClick={() => { deleteSavedReview(archive.fingerprint); onDeleteSaved(); }}><Trash2 size={14} /> Delete saved copy for this archive</button>
      </div>

      {pending && pending.ok && (
        <ConfirmDialog title="Replace your current review?" confirmLabel="Replace with imported review" danger onCancel={() => setPending(null)} onConfirm={() => { dispatch({ type: 'restore', state: pending.state }); setPending(null); }}>
          The file (saved {new Date(pending.exportedAt).toLocaleString()}) contains {Object.keys(pending.state.decisions).length} decisions and {Object.values(pending.state.fields).filter(Boolean).length} filled fields. Importing replaces what you have now.
        </ConfirmDialog>
      )}
    </div>
  );
}
