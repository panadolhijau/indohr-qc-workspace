import { useMemo, useRef, useState } from 'react';
import type JSZip from 'jszip';
import { AlertTriangle, CheckCircle2, FileDown, Loader2 } from 'lucide-react';
import type { InventoryEntry } from '../../types';
import { ATP_FIELDS, ATP_MAP, ATP_SLOTS } from '../../lib/atp/map';
import { validateFields } from '../../lib/atp/fields';
import { completeness, buildAtpDocument, outputFileName } from '../../lib/atp/session';
import { TemplateMismatchError, type GenerateReport } from '../../lib/atp/docx/generate';
import { openTemplate, validateTemplate, type TemplateIssue } from '../../lib/atp/docx/template';
import { watermarkSiteMismatch } from '../../lib/atp/ranking';
import { duplicateAssignments, type ReviewState } from '../../lib/review/model';
import type { AiRecordMap } from '../../lib/ai/records';
import { readEntryBlob } from '../../lib/zip/readEntry';
import { prepareForDocx } from '../../lib/image/canvas';
import { StatCard } from '../../components/StatCard';
import { formatTemplateReport } from '../../lib/atp/templateReport';
import { APP_VERSION } from '../../lib/review/persistence';

interface Props {
  zip: JSZip | undefined;
  entries: InventoryEntry[];
  state: ReviewState;
  records: AiRecordMap;
}

interface TemplateInfo {
  name: string;
  bytes: Uint8Array;
  issues: TemplateIssue[];
}

export function FinalizeTab({ zip, entries, state, records }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [template, setTemplate] = useState<TemplateInfo | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ report: GenerateReport; fileName: string } | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const comp = completeness(state);
  const fields = validateFields(state.fields);
  const fieldErrors = Object.keys(fields.errors);
  const dupes = duplicateAssignments(state);
  const label = (id: string) => ATP_SLOTS.find((s) => s.id === id)?.label ?? id;
  const fieldLabel = (id: string) => ATP_FIELDS.find((f) => f.id === id)?.label ?? id;

  const lists = useMemo(() => {
    const missing: string[] = [];
    const flagged: string[] = [];
    const unresolved: string[] = [];
    for (const s of ATP_SLOTS) {
      const d = state.decisions[s.id];
      if (d?.status === 'missing') missing.push(`${s.label}${d.note ? ` (${d.note})` : ''}`);
      else if (d?.status === 'flagged') flagged.push(`${s.label}${d.note ? ` (${d.note})` : ''}`);
      else if (!d && s.required) unresolved.push(s.label);
    }
    return { missing, flagged, unresolved };
  }, [state.decisions]);

  const mismatches = useMemo(() => {
    const out: string[] = [];
    for (const d of Object.values(state.decisions)) {
      if (d.status !== 'confirmed' || !d.entryId) continue;
      const rec = records[d.entryId];
      const m = rec?.status === 'ok' ? watermarkSiteMismatch(rec.analysis, state.fields.siteId) : null;
      if (m) out.push(`${label(d.slotId)}: watermark reads "${m}"`);
    }
    return out;
  }, [state.decisions, records, state.fields.siteId]);

  const images = entries.filter((e) => e.kind === 'image');
  const aiFailed = images.filter((e) => records[e.id]?.status === 'failed').length;
  const aiNone = images.filter((e) => !records[e.id]).length;

  const incomplete = lists.missing.length + lists.flagged.length + lists.unresolved.length + fields.missing.length > 0;
  const templateErrors = template?.issues.filter((i) => i.severity === 'error') ?? [];
  const canGenerate = !!template && templateErrors.length === 0 && fieldErrors.length === 0 && ack && !busy;

  async function loadTemplate(file: File) {
    setTemplateError(null);
    setResult(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const tpl = await openTemplate(bytes);
      setTemplate({ name: file.name, bytes, issues: validateTemplate(tpl, ATP_MAP) });
    } catch (e) {
      setTemplate(null);
      setTemplateError((e as Error).message || 'This file could not be read as a Word document.');
    }
  }

  async function generate() {
    if (!template || !zip) return;
    setBusy(true);
    setGenError(null);
    setResult(null);
    try {
      const { bytes, report } = await buildAtpDocument({
        templateBytes: template.bytes,
        state,
        readBlob: async (id) => {
          const e = entriesById.get(id);
          if (!e) throw new Error('A confirmed image is no longer in the archive.');
          return readEntryBlob(zip, e.path, e.extension);
        },
        prepare: prepareForDocx,
      });
      const fileName = outputFileName(state.fields.siteId, incomplete);
      const url = URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setResult({ report, fileName });
    } catch (e) {
      setGenError(e instanceof TemplateMismatchError ? `${e.message} ${e.issues.slice(0, 3).map((i) => `${i.where}: ${i.message}`).join(' | ')}` : `Could not generate the document: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const List = ({ title, items, tone }: { title: string; items: string[]; tone: 'warning' | 'danger' | 'neutral' }) =>
    items.length === 0 ? null : (
      <details className={`issue issue-${tone}`}>
        <summary>{title} ({items.length})</summary>
        <ul>{items.map((t) => <li key={t}>{t}</li>)}</ul>
      </details>
    );

  return (
    <div style={{ maxWidth: 900 }}>
      <div className="stats-grid">
        <StatCard label="Confirmed by you" value={comp.confirmed} />
        <StatCard label="Marked missing" value={comp.missing} tone={comp.missing ? 'danger' : undefined} />
        <StatCard label="Flagged for review" value={comp.flagged} tone={comp.flagged ? 'warning' : undefined} />
        <StatCard label="Unresolved (required)" value={comp.unresolvedRequired} tone={comp.unresolvedRequired ? 'danger' : undefined} />
        <StatCard label="Unresolved (optional)" value={comp.unresolvedOptional} />
        <StatCard label="Fields still empty" value={fields.missing.length} tone={fields.missing.length ? 'danger' : undefined} />
      </div>

      <div className="panel panel-padded" style={{ marginBottom: 16 }}>
        <div className="section-heading">Pre-generation checklist</div>
        {!incomplete && fieldErrors.length === 0 && <div className="notice notice-ok"><CheckCircle2 size={14} /> <div>Every required slot has your confirmed image and every required field is filled. This is still your judgment, not an automatic approval.</div></div>}
        <List title="Required fields still empty" items={fields.missing.map(fieldLabel)} tone="danger" />
        <List title="Fields with invalid values (must be fixed)" items={fieldErrors.map((id) => `${fieldLabel(id)}: ${fields.errors[id]}`)} tone="danger" />
        <List title="Required slots with no confirmed image" items={lists.unresolved} tone="danger" />
        <List title="Evidence you marked missing" items={lists.missing} tone="danger" />
        <List title="Flagged for review (not confirmed)" items={lists.flagged} tone="warning" />
        <List title="Same image confirmed for more than one slot" items={[...dupes].map(([id, slots]) => `${entriesById.get(id)?.name ?? id}: ${slots.map(label).join('; ')}`)} tone="warning" />
        <List title="Photo watermark names a different site" items={mismatches} tone="warning" />
        <List title="Values outside the usual range (check, not blocking)" items={Object.entries(fields.warnings).map(([id, w]) => `${fieldLabel(id)}: ${w}`)} tone="neutral" />
        {(aiFailed > 0 || aiNone > 0) && (
          <div className="notice notice-info" style={{ marginTop: 8 }}><AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} /> <div>{aiFailed} image(s) failed AI analysis and {aiNone} were never analysed. That does not block anything; those images could only be assigned manually.</div></div>
        )}
      </div>

      <div className="panel panel-padded" style={{ marginBottom: 16 }}>
        <div className="section-heading">1. Choose the ATP Word template</div>
        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: -4 }}>
          Pick the Nokia template file (a copy is in this project's <span className="mono">templates</span> folder). It stays on your computer. The app checks that its tables match the mapping and refuses to continue if they do not.
        </p>
        <button className="btn" onClick={() => fileRef.current?.click()}>Choose template .docx</button>
        <input ref={fileRef} type="file" accept=".docx" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) loadTemplate(f); e.target.value = ''; }} />
        {template && <span style={{ marginLeft: 10, fontSize: 12.5 }} className="mono">{template.name}</span>}
        {templateError && <div className="notice notice-danger" role="alert" style={{ marginTop: 10 }}><div>{templateError}</div></div>}
        {template && templateErrors.length === 0 && <div className="notice notice-ok" style={{ marginTop: 10 }}><CheckCircle2 size={14} /> <div>Template structure matches the mapping.{template.issues.length > 0 && ` (${template.issues.length} note${template.issues.length > 1 ? 's' : ''}: ${template.issues.map((i) => i.message).join(' ')})`}</div></div>}
        {template && templateErrors.length > 0 && (
          <div className="notice notice-danger" role="alert" style={{ marginTop: 10, flexDirection: 'column' }}>
            <div>
              <strong>This template does not match the expected ATP structure, so nothing will be generated.</strong> Nokia may have changed the template. This is a safety stop: continuing could put photos under the wrong heading or leave example photos in your document.
            </div>
            <ul style={{ margin: '4px 0 0 16px', maxHeight: 160, overflowY: 'auto' }}>
              {templateErrors.map((i, n) => <li key={n}>{i.where}: {i.message}</li>)}
            </ul>
            <div>
              <button
                className="btn btn-sm"
                onClick={async () => {
                  const text = formatTemplateReport({ fileName: template.name, appVersion: APP_VERSION, mapVersion: ATP_MAP.mapVersion, slotCount: ATP_SLOTS.length, issues: template.issues });
                  try {
                    await navigator.clipboard.writeText(text);
                    setCopied(true);
                  } catch {
                    window.prompt('Copy this report (Ctrl+C):', text);
                  }
                }}
              >
                {copied ? 'Report copied' : 'Copy problem report'}
              </button>
              <span style={{ marginLeft: 8, fontSize: 12 }}>Send it, together with the new .docx, to whoever maintains the mapping. The report has no photos or personal data.</span>
            </div>
          </div>
        )}
      </div>

      <div className="panel panel-padded">
        <div className="section-heading">2. Generate the Word document</div>
        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: -4 }}>
          The file contains the template from the cover through the GPS photos. The section starting at "SITE ACCEPTANCE DOCUMENT CHECKLIST" is not included. Anything unresolved, flagged or missing appears as a red placeholder, never as a substitute photo.
        </p>
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, marginBottom: 12 }}>
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} style={{ marginTop: 3 }} />
          <span>
            I reviewed the checklist above.
            {incomplete ? ' I understand this document is INCOMPLETE: gaps will be shown as red placeholders and the file name will end with _INCOMPLETE.' : ' I confirm the selected images and values are correct.'}
          </span>
        </label>
        <button className="btn btn-primary" disabled={!canGenerate} onClick={generate}>
          {busy ? <Loader2 size={14} className="spin" /> : <FileDown size={14} />} {busy ? 'Building document...' : incomplete ? 'Generate INCOMPLETE .docx' : 'Generate .docx'}
        </button>
        {!template && <span style={{ marginLeft: 10, fontSize: 12, color: 'var(--text-tertiary)' }}>Choose the template first.</span>}
        {genError && <div className="notice notice-danger" role="alert" style={{ marginTop: 12 }}><div>{genError}</div></div>}
        {result && (
          <div className="notice notice-ok" role="status" style={{ marginTop: 12 }}>
            <CheckCircle2 size={14} />
            <div>
              <strong>{result.fileName}</strong> was created and downloaded. {result.report.inserted.length} image(s) inserted; {result.report.placeholders.length} placeholder(s) left for you to resolve; {result.report.missingFields.length} field(s) marked "[NOT PROVIDED]". Open it in Word and check it before use.
              {result.report.warnings.length > 0 && <div>Notes: {result.report.warnings.join(' ')}</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
