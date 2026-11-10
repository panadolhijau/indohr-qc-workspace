/**
 * Review state model (v0.3).
 *
 * THE RULE THAT FIXES THE v0.2 "FALSE CONFIRMATION" BUG:
 * the ONLY action that can produce status 'confirmed' is `confirm`, and the
 * UI only dispatches it from an explicit "Confirm this image" button.
 * Clicking a thumbnail, previewing, AI ranking, restoring storage, or
 * importing a file can never create a confirmed decision on their own.
 * (Previewing/selecting is transient UI state and is not stored here.)
 */
import type { AtpSlot } from '../atp/map';

export type DecisionStatus = 'confirmed' | 'flagged' | 'missing';

export interface SlotDecision {
  slotId: string;
  status: DecisionStatus;
  /** Archive entry the decision refers to (required for 'confirmed'; optional for 'flagged'). */
  entryId?: string;
  note?: string;
  updatedAt: string;
}

export interface ReviewState {
  decisions: Record<string, SlotDecision>;
  /** Raw operator-entered ATP field values, by field id. */
  fields: Record<string, string>;
}

export const emptyReview = (): ReviewState => ({ decisions: {}, fields: {} });

export type ReviewAction =
  | { type: 'confirm'; slotId: string; entryId: string; now: string }
  | { type: 'clear'; slotId: string }
  | { type: 'flag'; slotId: string; entryId?: string; note?: string; now: string }
  | { type: 'missing'; slotId: string; note?: string; now: string }
  | { type: 'setField'; fieldId: string; value: string }
  | { type: 'restore'; state: ReviewState }
  | { type: 'reset' };

export function reviewReducer(state: ReviewState, action: ReviewAction): ReviewState {
  switch (action.type) {
    case 'confirm':
      return {
        ...state,
        decisions: { ...state.decisions, [action.slotId]: { slotId: action.slotId, status: 'confirmed', entryId: action.entryId, updatedAt: action.now } },
      };
    case 'flag':
      return {
        ...state,
        decisions: {
          ...state.decisions,
          [action.slotId]: { slotId: action.slotId, status: 'flagged', entryId: action.entryId, note: action.note?.trim() || undefined, updatedAt: action.now },
        },
      };
    case 'missing':
      return {
        ...state,
        decisions: { ...state.decisions, [action.slotId]: { slotId: action.slotId, status: 'missing', note: action.note?.trim() || undefined, updatedAt: action.now } },
      };
    case 'clear': {
      const next = { ...state.decisions };
      delete next[action.slotId];
      return { ...state, decisions: next };
    }
    case 'setField':
      return { ...state, fields: { ...state.fields, [action.fieldId]: action.value } };
    case 'restore':
      return { decisions: { ...action.state.decisions }, fields: { ...action.state.fields } };
    case 'reset':
      return emptyReview();
  }
}

/** What the operator sees for a slot. 'ai-suggested' is a recommendation only, never a decision. */
export type SlotDisplayStatus = 'confirmed' | 'flagged' | 'missing' | 'ai-suggested' | 'unresolved';

export function slotDisplayStatus(state: ReviewState, slot: Pick<AtpSlot, 'id'>, hasAiCandidates: boolean): SlotDisplayStatus {
  const d = state.decisions[slot.id];
  if (d) return d.status;
  return hasAiCandidates ? 'ai-suggested' : 'unresolved';
}

/** Entries that are confirmed for more than one slot (possible copy/paste mistakes). */
export function duplicateAssignments(state: ReviewState): Map<string, string[]> {
  const byEntry = new Map<string, string[]>();
  for (const d of Object.values(state.decisions)) {
    if (d.status !== 'confirmed' || !d.entryId) continue;
    byEntry.set(d.entryId, [...(byEntry.get(d.entryId) ?? []), d.slotId]);
  }
  for (const [k, v] of [...byEntry]) if (v.length < 2) byEntry.delete(k);
  return byEntry;
}

export function hasAnyDecision(state: ReviewState): boolean {
  return Object.keys(state.decisions).length > 0 || Object.values(state.fields).some((v) => v.trim() !== '');
}
