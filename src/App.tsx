import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type JSZip from 'jszip';
import type { InventoryEntry, InventoryStats, ProcessingWarning } from './types';
import { processZip } from './lib/zip/processZip';
import { archiveFingerprint } from './lib/archive/fingerprint';
import { emptyReview, hasAnyDecision, reviewReducer, type ReviewState } from './lib/review/model';
import { APP_VERSION, SCHEMA_VERSION, deleteSavedReview, loadSavedReview, saveReview, type SavedReview } from './lib/review/persistence';
import { UploadScreen } from './features/upload/UploadScreen';
import { ProcessingScreen } from './features/processing/ProcessingScreen';
import { Workspace } from './features/workspace/Workspace';
import { useAi } from './features/ai/useAi';

type Screen = 'upload' | 'processing' | 'workspace';

/** Stable empty list: a fresh [] each render would retrigger effects in useAi forever. */
const NO_ENTRIES: InventoryEntry[] = [];

interface Archive {
  name: string;
  size: number;
  fingerprint: string;
  zip: JSZip;
  entries: InventoryEntry[];
  warnings: ProcessingWarning[];
  stats: InventoryStats;
}

function statsOf(entries: InventoryEntry[], warnings: ProcessingWarning[]): InventoryStats {
  const s: InventoryStats = { totalEntries: entries.length, images: 0, pdfs: 0, xlsx: 0, other: 0, warnings: warnings.length };
  for (const e of entries) {
    if (e.kind === 'image') s.images++;
    else if (e.kind === 'pdf') s.pdfs++;
    else if (e.kind === 'xlsx') s.xlsx++;
    else s.other++;
  }
  return s;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('upload');
  const [error, setError] = useState<string | undefined>();
  const [progress, setProgress] = useState({ processed: 0, total: 0, stage: '' });
  const [fileName, setFileName] = useState('');
  const [archive, setArchive] = useState<Archive | null>(null);
  const [state, dispatch] = useReducer(reviewReducer, undefined, emptyReview);
  const [savedOffer, setSavedOffer] = useState<SavedReview | null>(null);
  const [autosaveFailed, setAutosaveFailed] = useState(false);
  /** Autosave only starts after the operator has dealt with a saved-copy offer (restore or start fresh). */
  const saveAllowed = useRef(false);

  const ai = useAi(archive?.zip, archive?.entries ?? NO_ENTRIES);

  const handleFile = useCallback(async (file: File) => {
    setError(undefined);
    setFileName(file.name);
    setProgress({ processed: 0, total: 0, stage: 'Reading archive' });
    setScreen('processing');
    try {
      const r = await processZip(file, (processed, total, stage) => setProgress({ processed, total, stage }));
      const fingerprint = archiveFingerprint(r.entries);
      const found = loadSavedReview(fingerprint);
      dispatch({ type: 'reset' }); // a new upload ALWAYS starts blank
      setArchive({ name: file.name, size: file.size, fingerprint, zip: r.zip, entries: r.entries, warnings: r.warnings, stats: statsOf(r.entries, r.warnings) });
      if (found.kind === 'found') {
        setSavedOffer(found.saved);
        saveAllowed.current = false;
      } else {
        setSavedOffer(null);
        saveAllowed.current = true;
      }
      setScreen('workspace');
    } catch (e) {
      setError((e as Error).message || 'Something went wrong while reading this archive.');
      setScreen('upload');
    }
  }, []);

  // Autosave (only after a restore/fresh decision, and never for an empty untouched session).
  useEffect(() => {
    if (!archive || !saveAllowed.current || !hasAnyDecision(state)) return;
    const saved: SavedReview = {
      schema: SCHEMA_VERSION,
      appVersion: APP_VERSION,
      archive: { fingerprint: archive.fingerprint, name: archive.name, size: archive.size, entryCount: archive.entries.length },
      savedAt: new Date().toISOString(),
      state,
    };
    setAutosaveFailed(!saveReview(saved));
  }, [state, archive]);

  const restore = useCallback(() => {
    if (!savedOffer) return;
    dispatch({ type: 'restore', state: savedOffer.state as ReviewState });
    saveAllowed.current = true;
    setSavedOffer(null);
  }, [savedOffer]);
  const declineRestore = useCallback(() => {
    saveAllowed.current = true;
    setSavedOffer(null);
  }, []);

  const startOver = useCallback(() => {
    setArchive(null);
    setSavedOffer(null);
    dispatch({ type: 'reset' });
    saveAllowed.current = false;
    setError(undefined);
    setScreen('upload');
  }, []);

  const deleteSaved = useCallback(() => {
    if (archive) deleteSavedReview(archive.fingerprint);
    setSavedOffer(null);
  }, [archive]);

  const workspaceArchive = useMemo(() => (archive ? { ...archive } : null), [archive]);

  if (screen === 'upload') return <UploadScreen onFileSelected={handleFile} errorMessage={error} />;
  if (screen === 'processing') return <ProcessingScreen fileName={fileName} stage={progress.stage} processed={progress.processed} total={progress.total} />;
  if (!workspaceArchive) return null;

  return (
    <Workspace
      archive={workspaceArchive}
      state={state}
      dispatch={dispatch}
      ai={ai}
      savedOffer={savedOffer}
      onRestore={restore}
      onDeclineRestore={declineRestore}
      autosaveFailed={autosaveFailed}
      onDeleteSaved={deleteSaved}
      onStartOver={startOver}
    />
  );
}
