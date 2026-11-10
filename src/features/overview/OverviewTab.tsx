import { AlertTriangle, Info, OctagonAlert, ShieldCheck } from 'lucide-react';
import type { InventoryStats, ProcessingWarning } from '../../types';
import type { AiController } from '../ai/useAi';
import { AiPanel } from '../ai/AiPanel';
import { StatCard } from '../../components/StatCard';

const SEV = { error: <OctagonAlert size={14} color="var(--danger)" />, warning: <AlertTriangle size={14} color="var(--warning)" />, info: <Info size={14} color="var(--info)" /> };

export function OverviewTab({ stats, warnings, ai }: { stats: InventoryStats; warnings: ProcessingWarning[]; ai: AiController }) {
  return (
    <div style={{ maxWidth: 980 }}>
      <div className="stats-grid">
        <StatCard label="Files in ZIP" value={stats.totalEntries} />
        <StatCard label="Images" value={stats.images} />
        <StatCard label="PDFs" value={stats.pdfs} />
        <StatCard label="Spreadsheets" value={stats.xlsx} />
        <StatCard label="Other / unsupported" value={stats.other} />
        <StatCard label="Processing warnings" value={stats.warnings} tone={stats.warnings ? 'warning' : undefined} />
      </div>

      <AiPanel ai={ai} />

      <div className="panel panel-padded" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
          <ShieldCheck size={16} color="var(--success)" />
          <div className="section-heading" style={{ margin: 0 }}>Where your data goes</div>
        </div>
        <table className="data-table" style={{ fontSize: 12.5 }}>
          <tbody>
            <tr><td style={{ width: 220 }}><strong>The ZIP and all files</strong></td><td>Read inside your browser. Never uploaded as a whole.</td></tr>
            <tr><td><strong>Photos, only if you press "Analyse"</strong></td><td>Each is shrunk, then sent through this app's server to the AI provider. File names are not sent.</td></tr>
            <tr><td><strong>Your decisions and typed fields</strong></td><td>Kept in this browser (local storage). Not sent anywhere.</td></tr>
            <tr><td><strong>The Word file</strong></td><td>Built in your browser from the template you choose and your confirmed photos. Not uploaded.</td></tr>
          </tbody>
        </table>
      </div>

      <div className="panel panel-padded">
        <div className="section-heading" style={{ marginBottom: 8 }}>Processing warnings</div>
        {warnings.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No warnings while reading this archive.</div>
        ) : (
          warnings.map((w) => (
            <div key={w.id} style={{ display: 'flex', gap: 8, fontSize: 12.5, marginBottom: 6 }}>
              <span style={{ marginTop: 1 }}>{SEV[w.severity]}</span>
              <span>{w.message} {w.path && <span className="mono" style={{ color: 'var(--text-tertiary)' }}>{w.path}</span>}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
