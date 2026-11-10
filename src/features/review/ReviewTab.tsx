import { useMemo, useState } from 'react';
import type JSZip from 'jszip';
import { CheckCircle2, Circle, Flag, Sparkles, XCircle, Search, AlertTriangle, Eye } from 'lucide-react';
import type { InventoryEntry } from '../../types';
import { ATP_SLOTS, type AtpSlot } from '../../lib/atp/map';
import { filenameHintsOnly, rankForSlot, watermarkSiteMismatch, type RankedCandidate } from '../../lib/atp/ranking';
import { duplicateAssignments, slotDisplayStatus, type ReviewAction, type ReviewState, type SlotDisplayStatus } from '../../lib/review/model';
import type { AiRecordMap } from '../../lib/ai/records';
import { nowIso, formatBytes } from '../../lib/utils';
import { useEntryPreview } from '../../lib/zip/useEntryPreview';
import { useImageDimensions, isUnusuallySmall } from '../../lib/zip/useImageDimensions';
import { LazyThumb } from '../../components/LazyThumb';
import { Badge } from '../../components/Badge';

interface Props {
  zip: JSZip | undefined;
  entries: InventoryEntry[];
  records: AiRecordMap;
  state: ReviewState;
  dispatch: (a: ReviewAction) => void;
}

const ICON: Record<SlotDisplayStatus, JSX.Element> = {
  confirmed: <CheckCircle2 size={14} color="var(--success)" aria-label="Confirmed by operator" />,
  flagged: <Flag size={14} color="var(--warning)" aria-label="Flagged for review" />,
  missing: <XCircle size={14} color="var(--danger)" aria-label="Marked missing" />,
  'ai-suggested': <Sparkles size={14} color="var(--accent)" aria-label="AI suggested" />,
  unresolved: <Circle size={14} color="var(--text-tertiary)" aria-label="Unresolved" />,
};
const WORD: Record<SlotDisplayStatus, string> = {
  confirmed: 'Confirmed by operator',
  flagged: 'Flagged for review',
  missing: 'Marked missing',
  'ai-suggested': 'AI suggested',
  unresolved: 'Unresolved',
};

type Pane = 'ai' | 'all' | 'hints';

export function ReviewTab({ zip, entries, records, state, dispatch }: Props) {
  const [activeId, setActiveId] = useState(ATP_SLOTS[0].id);
  /** Which image is being LOOKED AT per slot. Transient UI state: looking is never a decision. */
  const [viewing, setViewing] = useState<Record<string, string>>({});
  const [pane, setPane] = useState<Pane>('ai');
  const [noteMode, setNoteMode] = useState<null | 'flag' | 'missing'>(null);
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(60);

  const slot = ATP_SLOTS.find((s) => s.id === activeId)!;
  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const images = useMemo(() => entries.filter((e) => e.kind === 'image'), [entries]);
  const anyAnalyzed = useMemo(() => images.some((e) => records[e.id]?.status === 'ok'), [images, records]);

  const ranked = useMemo(() => {
    const m = new Map<string, RankedCandidate[]>();
    for (const s of ATP_SLOTS) m.set(s.id, rankForSlot(s, entries, records));
    return m;
  }, [entries, records]);

  const dupes = useMemo(() => duplicateAssignments(state), [state]);
  const decision = state.decisions[slot.id];
  const candidates = ranked.get(slot.id) ?? [];
  const viewId = viewing[slot.id] ?? decision?.entryId ?? candidates[0]?.entry.id;
  const viewEntry = viewId ? entriesById.get(viewId) : undefined;
  const viewRanked = candidates.find((c) => c.entry.id === viewEntry?.id);
  const rec = viewEntry ? records[viewEntry.id] : undefined;
  const analysis = rec?.status === 'ok' ? rec.analysis : undefined;

  const { url, loading, error } = useEntryPreview(zip, viewEntry, !!viewEntry);
  const dims = useImageDimensions(url);
  const siteId = state.fields.siteId;
  const mismatch = analysis ? watermarkSiteMismatch(analysis, siteId) : null;
  const alsoConfirmedIn = viewEntry ? (dupes.get(viewEntry.id) ?? []).filter((id) => id !== slot.id) : [];
  const status = slotDisplayStatus(state, slot, candidates.length > 0);

  const groups = useMemo(() => {
    const out: { section: string; groups: { group: string; slots: AtpSlot[] }[] }[] = [];
    for (const s of ATP_SLOTS) {
      let sec = out.find((x) => x.section === s.section);
      if (!sec) out.push((sec = { section: s.section, groups: [] }));
      let g = sec.groups.find((x) => x.group === s.group);
      if (!g) sec.groups.push((g = { group: s.group, slots: [] }));
      g.slots.push(s);
    }
    return out;
  }, []);

  const select = (id: string) => {
    setActiveId(id);
    setNoteMode(null);
    setNote('');
    setPane('ai');
  };
  const view = (entryId: string) => setViewing((v) => ({ ...v, [slot.id]: entryId }));

  const allFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? images.filter((e) => e.path.toLowerCase().includes(q)) : images;
  }, [images, query]);
  const hints = useMemo(() => filenameHintsOnly(slot, entries, records), [slot, entries, records]);

  const confirmedHere = decision?.status === 'confirmed' ? decision.entryId : undefined;
  const viewIsConfirmedHere = !!viewEntry && confirmedHere === viewEntry.id;

  return (
    <div className="review-layout">
      {/* ---------- slot list ---------- */}
      <div className="slot-list" aria-label="ATP photo slots">
        <div className="legend">
          {(['confirmed', 'flagged', 'missing', 'ai-suggested', 'unresolved'] as SlotDisplayStatus[]).map((s) => (
            <span key={s} title={WORD[s]}>
              {ICON[s]} {s === 'ai-suggested' ? 'AI suggested' : s === 'confirmed' ? 'Confirmed (you)' : s === 'flagged' ? 'Flagged' : s === 'missing' ? 'Missing' : 'Unresolved'}
            </span>
          ))}
        </div>
        {groups.map((sec) => (
          <div key={sec.section} style={{ marginBottom: 12 }}>
            <div className="section-heading" style={{ marginBottom: 2 }}>{sec.section}</div>
            {sec.groups.map((g) => (
              <div key={g.group}>
                {sec.groups.length > 1 && g.group !== sec.section && <div className="group-label">{g.group}</div>}
                {g.slots.map((s) => {
                  const cands = ranked.get(s.id)?.length ?? 0;
                  const st = slotDisplayStatus(state, s, cands > 0);
                  return (
                    <div key={s.id} role="button" tabIndex={0} className={`slot-list-item${s.id === activeId ? ' active' : ''}`} onClick={() => select(s.id)} onKeyDown={(e) => e.key === 'Enter' && select(s.id)}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                        {ICON[st]}
                        <span className="ellipsis">{s.label}</span>
                        {!s.required && <span className="muted-tag">optional</span>}
                      </span>
                      {st === 'ai-suggested' && <span className="count-pill">{cands}</span>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* ---------- viewer ---------- */}
      <div className="viewer">
        <div className="viewer-head">
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{slot.label}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>{slot.section}{slot.labelConfidence === 'inferred' ? ' · cell meaning inferred from layout' : ''}</div>
          </div>
          <div className="state-box" data-testid="human-state">
            <div className="state-label">Your decision</div>
            {status === 'confirmed' || status === 'flagged' || status === 'missing' ? (
              <Badge tone={status === 'confirmed' ? 'success' : status === 'flagged' ? 'warning' : 'danger'}>{WORD[status]}</Badge>
            ) : (
              <Badge tone="neutral">None yet</Badge>
            )}
          </div>
        </div>

        {slot.note && <div className="slot-note">{slot.note}</div>}

        <div className="preview-area">
          {!viewEntry ? (
            <div className="empty-preview">
              {anyAnalyzed ? 'No image matched this slot well. Look in "All images", or mark the evidence as missing.' : 'No AI analysis yet. Run it from the Overview tab, or choose an image from "All images".'}
            </div>
          ) : loading ? (
            <div className="empty-preview">Loading preview...</div>
          ) : error ? (
            <div className="empty-preview">Could not load this image: {error}</div>
          ) : (
            <img src={url} alt={viewEntry.name} />
          )}
        </div>

        {viewEntry && (
          <div className="viewer-meta">
            <div className="mono" title={viewEntry.path}>{viewEntry.path}</div>
            <div className="meta-line">
              {formatBytes(viewEntry.size)}
              {dims && <> · {dims.width} × {dims.height} px</>}
              {isUnusuallySmall(dims) && <Badge tone="warning">Unusually small</Badge>}
              {viewRanked && !viewIsConfirmedHere && <Badge tone="accent">AI suggestion · not a decision</Badge>}
              {viewIsConfirmedHere && <Badge tone="success">This is your confirmed image</Badge>}
              {confirmedHere && !viewIsConfirmedHere && <Badge tone="info">A different image is confirmed for this slot</Badge>}
            </div>

            {analysis ? (
              <div className="ai-box">
                <div className="ai-title"><Sparkles size={12} /> What the AI saw (it can be wrong)</div>
                <div>{analysis.description}</div>
                {viewRanked && (
                  <div className="ai-line">Why suggested: {viewRanked.reasons.join(' ')} <span className="score">relative score {viewRanked.score.toFixed(2)}</span></div>
                )}
                {!viewRanked && <div className="ai-line">The AI does not think this image is a good match for this slot. Its best guesses: {analysis.categories.map((c) => `${c.category.replace(/_/g, ' ')} ${c.score.toFixed(2)}`).join(', ') || 'none'}.</div>}
                {analysis.visibleText.length > 0 && <div className="ai-line">Text it read: {analysis.visibleText.join(' · ')}</div>}
                {analysis.uncertainty && <div className="ai-line">Uncertainty: {analysis.uncertainty}</div>}
              </div>
            ) : (
              <div className="ai-box ai-none">{rec?.status === 'failed' ? `AI analysis failed for this image: ${rec.error.message}` : 'No AI analysis for this image. You are judging it by eye.'}</div>
            )}

            {mismatch && (
              <div className="notice notice-danger" role="alert">
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>The photo watermark seems to read site "<strong>{mismatch}</strong>", which differs from the Site ID you entered ("{siteId}"). Check that this photo belongs to this site.</div>
              </div>
            )}
            {alsoConfirmedIn.length > 0 && (
              <div className="notice notice-warning" role="status">
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>This same image is already confirmed for {alsoConfirmedIn.length} other slot{alsoConfirmedIn.length > 1 ? 's' : ''}: {alsoConfirmedIn.map((id) => ATP_SLOTS.find((s) => s.id === id)?.label ?? id).join('; ')}.</div>
              </div>
            )}
          </div>
        )}

        <div className="action-row">
          <button className="btn btn-primary" disabled={!viewEntry || viewIsConfirmedHere} onClick={() => viewEntry && dispatch({ type: 'confirm', slotId: slot.id, entryId: viewEntry.id, now: nowIso() })}>
            <CheckCircle2 size={14} /> {viewIsConfirmedHere ? 'Confirmed' : confirmedHere ? 'Replace confirmed image with this one' : 'Confirm this image'}
          </button>
          <button className="btn" onClick={() => setNoteMode(noteMode === 'flag' ? null : 'flag')}><Flag size={14} /> Flag for review</button>
          <button className="btn" onClick={() => setNoteMode(noteMode === 'missing' ? null : 'missing')}><XCircle size={14} /> Mark evidence missing</button>
          {decision && <button className="btn" onClick={() => dispatch({ type: 'clear', slotId: slot.id })}>Clear my decision</button>}
        </div>
        {noteMode && (
          <div className="note-row">
            <input className="text-input" style={{ flex: 1 }} autoFocus placeholder={noteMode === 'flag' ? 'Why does it need review? (blurry, wrong sector, unreadable label...)' : 'Why is it missing? (not photographed, must retake...)'} value={note} onChange={(e) => setNote(e.target.value)} />
            <button
              className="btn btn-primary"
              onClick={() => {
                dispatch(noteMode === 'flag' ? { type: 'flag', slotId: slot.id, entryId: viewEntry?.id, note, now: nowIso() } : { type: 'missing', slotId: slot.id, note, now: nowIso() });
                setNoteMode(null);
                setNote('');
              }}
            >
              Save
            </button>
          </div>
        )}
        {decision?.note && !noteMode && <div className="saved-note">Your note: {decision.note}</div>}
      </div>

      {/* ---------- candidates ---------- */}
      <div className="candidate-pane">
        <div className="pane-tabs" role="tablist">
          <button role="tab" aria-selected={pane === 'ai'} className={pane === 'ai' ? 'active' : ''} onClick={() => setPane('ai')}>AI suggestions ({candidates.length})</button>
          <button role="tab" aria-selected={pane === 'all'} className={pane === 'all' ? 'active' : ''} onClick={() => setPane('all')}>All images ({images.length})</button>
          <button role="tab" aria-selected={pane === 'hints'} className={pane === 'hints' ? 'active' : ''} onClick={() => setPane('hints')}>File-name hints ({hints.length})</button>
        </div>

        {pane === 'ai' && (
          <div>
            <div className="pane-hint"><Eye size={12} /> Clicking an image only <strong>previews</strong> it. Nothing is confirmed until you press "Confirm this image".</div>
            {candidates.length === 0 && <div className="pane-empty">{anyAnalyzed ? 'No AI suggestion for this slot.' : 'Run AI analysis first (Overview tab).'}</div>}
            {candidates.map((c) => (
              <CandidateRow key={c.entry.id} zip={zip} entry={c.entry} sub={c.reasons[0]} score={c.score} viewing={viewEntry?.id === c.entry.id} confirmed={confirmedHere === c.entry.id} warn={c.sectorConflict} onView={() => view(c.entry.id)} />
            ))}
          </div>
        )}

        {pane === 'all' && (
          <div>
            <div style={{ position: 'relative', marginBottom: 8 }}>
              <Search size={13} style={{ position: 'absolute', left: 8, top: 9, color: 'var(--text-tertiary)' }} />
              <input className="text-input" style={{ paddingLeft: 26, width: '100%' }} placeholder="Search by file name" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(60); }} />
            </div>
            <div className="thumb-grid">
              {allFiltered.slice(0, limit).map((e) => (
                <button key={e.id} className={`thumb-cell${viewEntry?.id === e.id ? ' viewing' : ''}`} onClick={() => view(e.id)} title={e.path}>
                  <LazyThumb zip={zip} entry={e} size={78} />
                  <div className="ellipsis">{e.name}</div>
                  {records[e.id]?.status === 'ok' && <div className="cat">{(records[e.id] as any).analysis.categories[0]?.category.replace(/_/g, ' ') ?? 'unclear'}</div>}
                </button>
              ))}
            </div>
            {limit < allFiltered.length && <button className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => setLimit((l) => l + 60)}>Show more ({allFiltered.length - limit})</button>}
          </div>
        )}

        {pane === 'hints' && (
          <div>
            <div className="notice notice-warning" role="note">
              <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>These images were NOT visually checked. Their file names merely mention this topic, and file names are often wrong. Look at each image before confirming.</div>
            </div>
            {hints.length === 0 && <div className="pane-empty">No un-analysed image has a matching file name.</div>}
            {hints.map((e) => (
              <CandidateRow key={e.id} zip={zip} entry={e} sub="file name hint, not verified" viewing={viewEntry?.id === e.id} confirmed={confirmedHere === e.id} onView={() => view(e.id)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function CandidateRow({ zip, entry, sub, score, viewing, confirmed, warn, onView }: { zip: JSZip | undefined; entry: InventoryEntry; sub: string; score?: number; viewing: boolean; confirmed: boolean; warn?: boolean; onView: () => void }) {
  return (
    <div role="button" tabIndex={0} className={`cand-row${viewing ? ' viewing' : ''}`} onClick={onView} onKeyDown={(e) => e.key === 'Enter' && onView()} aria-label={`Preview ${entry.name}`}>
      <LazyThumb zip={zip} entry={entry} size={52} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="ellipsis" style={{ fontSize: 12.5, fontWeight: 500 }} title={entry.path}>{entry.name}</div>
        <div className="ellipsis" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{sub}</div>
        <div style={{ display: 'flex', gap: 4, marginTop: 2, flexWrap: 'wrap' }}>
          {score !== undefined && <span className="score-pill">AI {score.toFixed(2)}</span>}
          {warn && <Badge tone="warning">other sector?</Badge>}
          {viewing && <Badge tone="info">previewing</Badge>}
          {confirmed && <Badge tone="success">confirmed by you</Badge>}
        </div>
      </div>
    </div>
  );
}
