import { Loader2 } from 'lucide-react';
import { ProgressBar } from '../../components/ProgressBar';

interface Props {
  stage: string;
  processed: number;
  total: number;
  fileName: string;
}

export function ProcessingScreen({ stage, processed, total, fileName }: Props) {
  return (
    <div style={{ maxWidth: 480, margin: '80px auto', textAlign: 'center' }}>
      <Loader2 size={28} className="spin" color="var(--accent)" />
      <div style={{ fontWeight: 600, fontSize: 14, margin: '14px 0 4px' }}>Processing {fileName}</div>
      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 16 }}>{stage}</div>
      <ProgressBar value={processed} max={Math.max(total, 1)} />
      <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)', marginTop: 8 }}>
        {total > 0 ? `${processed} / ${total} entries` : 'Reading archive...'}
      </div>
      <style>{`
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
