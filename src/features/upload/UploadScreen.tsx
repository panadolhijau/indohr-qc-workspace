import { useCallback, useRef, useState } from 'react';
import { UploadCloud, ShieldCheck, FileWarning } from 'lucide-react';

interface Props {
  onFileSelected: (file: File) => void;
  errorMessage?: string;
}

export function UploadScreen({ onFileSelected, errorMessage }: Props) {
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      onFileSelected(files[0]);
    },
    [onFileSelected]
  );

  return (
    <div style={{ maxWidth: 640, margin: '40px auto' }}>
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 6px' }}>IndoHR QC Workspace</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, margin: 0 }}>
          Upload the evidence ZIP you downloaded from NDPD for a Nokia Surge site to review photos and documents
          against the ATP evidence slots. This is an internal QC assistance tool -- it does not submit anything to
          Nokia and is not an official Nokia application.
        </p>
      </div>

      <div
        className={`upload-dropzone${dragActive ? ' drag-active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        <UploadCloud size={32} color="var(--text-tertiary)" style={{ marginBottom: 10 }} />
        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>Drag and drop the NDPD ZIP here</div>
        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 16 }}>
          or click below to browse your computer. Only .zip files are accepted.
        </div>
        <button className="btn btn-primary" onClick={() => inputRef.current?.click()}>
          Browse files
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".zip"
          style={{ display: 'none' }}
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {errorMessage && (
        <div
          className="panel panel-padded"
          style={{ marginTop: 16, borderColor: 'var(--danger)', display: 'flex', gap: 10, alignItems: 'flex-start' }}
        >
          <FileWarning size={16} color="var(--danger)" style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ fontSize: 13, color: 'var(--danger)' }}>{errorMessage}</div>
        </div>
      )}

      <div
        className="panel panel-padded"
        style={{ marginTop: 16, display: 'flex', gap: 10, alignItems: 'flex-start' }}
      >
        <ShieldCheck size={16} color="var(--success)" style={{ flexShrink: 0, marginTop: 1 }} />
        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>The ZIP is read locally.</strong> Opening it does not upload anything. Photos are
          sent to the AI provider only if you later press "Analyse", and only after a confirmation that shows what will be sent. Your
          decisions stay in this browser unless you export them.</div>
      </div>
    </div>
  );
}
