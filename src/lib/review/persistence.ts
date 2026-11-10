/**
 * Browser persistence for review progress.
 *
 * Safety properties (all covered by tests):
 * - Keys are namespaced and versioned (`indohr-qc:v3:`), so data written by
 *   another release can never be read as v3 state.
 * - Keyed by the archive CONTENT fingerprint, not by file name / size.
 * - Loading is separate from applying: nothing here modifies the live
 *   session. The UI must show a banner and the operator must choose
 *   "Restore" explicitly.
 * - Saves report success/failure honestly.
 */
import type { ReviewState } from './model';

export const STORAGE_NS = 'indohr-qc:v3';
export const SCHEMA_VERSION = 3;
export const APP_VERSION = '0.3.1';

export interface SavedReview {
  schema: typeof SCHEMA_VERSION;
  appVersion: string;
  archive: { fingerprint: string; name: string; size: number; entryCount: number };
  savedAt: string;
  state: ReviewState;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const key = (fingerprint: string) => `${STORAGE_NS}:review:${fingerprint}`;
const defaultStorage = (): StorageLike | undefined => (typeof window !== 'undefined' ? window.localStorage : undefined);

export function saveReview(saved: SavedReview, storage: StorageLike | undefined = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key(saved.archive.fingerprint), JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

export type LoadResult = { kind: 'none' } | { kind: 'found'; saved: SavedReview } | { kind: 'unusable'; reason: string };

export function loadSavedReview(fingerprint: string, storage: StorageLike | undefined = defaultStorage()): LoadResult {
  if (!storage) return { kind: 'none' };
  let raw: string | null;
  try {
    raw = storage.getItem(key(fingerprint));
  } catch {
    return { kind: 'unusable', reason: 'Browser storage could not be read.' };
  }
  if (!raw) return { kind: 'none' };
  try {
    const parsed = JSON.parse(raw) as Partial<SavedReview>;
    if (parsed?.schema !== SCHEMA_VERSION) return { kind: 'unusable', reason: 'A saved review exists but was written by an incompatible version.' };
    if (parsed.archive?.fingerprint !== fingerprint) return { kind: 'unusable', reason: 'A saved review exists but belongs to a different archive.' };
    if (!parsed.state || typeof parsed.state !== 'object' || typeof parsed.state.decisions !== 'object' || typeof parsed.state.fields !== 'object') {
      return { kind: 'unusable', reason: 'A saved review exists but is damaged.' };
    }
    return { kind: 'found', saved: parsed as SavedReview };
  } catch {
    return { kind: 'unusable', reason: 'A saved review exists but is damaged.' };
  }
}

export function deleteSavedReview(fingerprint: string, storage: StorageLike | undefined = defaultStorage()): void {
  try {
    storage?.removeItem(key(fingerprint));
  } catch {
    /* ignore */
  }
}
