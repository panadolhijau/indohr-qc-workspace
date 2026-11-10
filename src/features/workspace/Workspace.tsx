import { useMemo, useState } from 'react';
import type JSZip from 'jszip';
import { LayoutGrid, FolderOpen, Images, ClipboardList, FileCheck2, LifeBuoy, RotateCcw, AlertTriangle } from 'lucide-react';
import type { InventoryEntry, InventoryStats, ProcessingWarning } from '../../types';
import type { ReviewAction, ReviewState } from '../../lib/review/model';
import { hasAnyDecision } from '../../lib/review/model';
import type { SavedReview } from '../../lib/review/persistence';
import { OverviewTab } from '../overview/OverviewTab';
import { InventoryView } from '../inventory/InventoryView';
import { ReviewTab } from '../review/ReviewTab';
import { FieldsTab } from '../fields/FieldsTab';
import { FinalizeTab } from '../finalize/FinalizeTab';
import { RecoveryTab } from '../recovery/RecoveryTab';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import type { AiController } from '../ai/useAi';

type Tab = 'overview' | 'inventory' | 'review' | 'fields' | 'finalize' | 'recovery';

export interface WorkspaceProps {
  archive: { name: string; size: number; fingerprint: string; zip: JSZip | undefined; entries: InventoryEntry[]; warnings: ProcessingWarning[]; stats: InventoryStats };
  state: ReviewState;
  dispatch: (a: ReviewAction) => void;
  ai: AiController;
  /** A saved review for this exact archive that has NOT been applied. */
  savedOffer: SavedReview | null;
  onRestore: () => void;
  onDeclineRestore: () => void;
  autosaveFailed: boolean;
  onDeleteSaved: () => void;
  onStartOver: () => void;
}

const NAV: { id: Tab; label: string; icon: JSX.Element }[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutGrid size={15} /> },
  { id: 'inventory', label: 'Inventory', icon: <FolderOpen size={15} /> },
  { id: 'review', label: 'Photo review', icon: <Images size={15} /> },
  { id: 'fields', label: 'ATP fields', icon: <ClipboardList size={15} /> },
  { id: 'finalize', label: 'Finalize', icon: <FileCheck2 size={15} /> },
  { id: 'recovery', label: 'Recovery', icon: <LifeBuoy size={15} /> },
];

export function Workspace(p: WorkspaceProps) {
  const [tab, setTab] = useState<Tab>('overview');
  const [confirmStartOver, setConfirmStartOver] = useState(false);
  const { archive, state } = p;
  const warningPaths = useMemo(() => new Set(archive.warnings.filter((w) => w.path).map((w) => w.path!)), [archive.warnings]);
  const entryIds = useMemo(() => new Set(archive.entries.map((e) => e.id)), [archive.entries]);
  const nDecisions = Object.keys(state.decisions).length;

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="app-brand">
          <div className="app-brand-title">IndoHR QC Workspace</div>
          <div className="app-brand-subtitle">Nokia Surge · internal tool · v0.3.1</div>
        </div>
        {NAV.map((n) => (
          <button key={n.id} className={`app-nav-item${tab === n.id ? ' active' : ''}`} onClick={() => setTab(n.id)}>
            {n.icon}
            {n.label}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button className="app-nav-item" onClick={() => (hasAnyDecision(state) ? setConfirmStartOver(true) : p.onStartOver())}>
          <RotateCcw size={15} /> Start over
        </button>
      </aside>

      <div className="app-main">
        <div className="app-topbar">
          <div>
            <div className="app-topbar-title">{archive.name}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>Archive fingerprint {archive.fingerprint.slice(0, 10)} · {archive.entries.length} files</div>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Internal QC assistant. Not an official Nokia tool; nothing is submitted anywhere.</div>
        </div>

        <div className="app-content">
          {p.savedOffer && (
            <div className="notice notice-info banner" role="alert">
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ flex: 1 }}>
                <strong>A saved review exists for this exact ZIP</strong> (saved {new Date(p.savedOffer.savedAt).toLocaleString()}, {Object.keys(p.savedOffer.state.decisions).length} decisions). It has <u>not</u> been applied. This session starts blank.
              </div>
              <button className="btn btn-sm btn-primary" onClick={p.onRestore}>Restore saved review</button>
              <button className="btn btn-sm" onClick={p.onDeclineRestore}>Start fresh</button>
            </div>
          )}
          {p.autosaveFailed && (
            <div className="notice notice-warning banner" role="status">
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>Auto-save to this browser is not working (private window or storage full). Use Recovery &gt; Export review file regularly.</div>
            </div>
          )}

          {tab === 'overview' && <OverviewTab stats={archive.stats} warnings={archive.warnings} ai={p.ai} />}
          {tab === 'inventory' && <InventoryView zip={archive.zip} entries={archive.entries} warningPaths={warningPaths} archiveName={archive.name} records={p.ai.records} />}
          {tab === 'review' && <ReviewTab zip={archive.zip} entries={archive.entries} records={p.ai.records} state={state} dispatch={p.dispatch} />}
          {tab === 'fields' && <FieldsTab state={state} dispatch={p.dispatch} />}
          {tab === 'finalize' && <FinalizeTab zip={archive.zip} entries={archive.entries} state={state} records={p.ai.records} />}
          {tab === 'recovery' && <RecoveryTab state={state} dispatch={p.dispatch} archive={{ fingerprint: archive.fingerprint, name: archive.name, entryCount: archive.entries.length }} entryIds={entryIds} onDeleteSaved={p.onDeleteSaved} />}
        </div>
      </div>

      {confirmStartOver && (
        <ConfirmDialog title="Start over?" confirmLabel="Start over" danger onCancel={() => setConfirmStartOver(false)} onConfirm={() => { setConfirmStartOver(false); p.onStartOver(); }}>
          <p style={{ marginTop: 0 }}>This closes the current ZIP and clears what is on screen: {nDecisions} decision(s) and your typed fields.</p>
          <p>Your progress is auto-saved in this browser. If you upload the same ZIP again you will be offered to restore it. To keep a copy you can move to another computer, cancel and use Recovery &gt; Export first.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
