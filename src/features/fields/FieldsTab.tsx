import { useMemo } from 'react';
import { ATP_FIELDS, type AtpField } from '../../lib/atp/map';
import { checkField, normalizeNumeric } from '../../lib/atp/fields';
import type { ReviewAction, ReviewState } from '../../lib/review/model';

export function FieldsTab({ state, dispatch }: { state: ReviewState; dispatch: (a: ReviewAction) => void }) {
  const sections = useMemo(() => {
    const out: { section: string; fields: AtpField[] }[] = [];
    for (const f of ATP_FIELDS) {
      let s = out.find((x) => x.section === f.section);
      if (!s) out.push((s = { section: f.section, fields: [] }));
      s.fields.push(f);
    }
    return out;
  }, []);

  return (
    <div className="panel panel-padded" style={{ maxWidth: 860 }}>
      <div className="section-heading">ATP fields</div>
      <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: -4 }}>
        These come from the Word template. You type them; nothing is guessed from file names, photos, or the example site in the template. Antenna height, azimuth and mechanical values are numbers you provide. The Site ID and Site Name you enter here are used in every place the template shows them.
      </p>
      {sections.map(({ section, fields }) => (
        <div key={section} style={{ marginBottom: 22 }}>
          <div style={{ fontWeight: 600, fontSize: 13, margin: '10px 0 2px' }}>{section}</div>
          {fields.map((f) => {
            const value = state.fields[f.id] ?? '';
            const c = checkField(f, value);
            const set = (v: string) => dispatch({ type: 'setField', fieldId: f.id, value: v });
            const id = `field-${f.id}`;
            return (
              <div className="field-row" key={f.id}>
                <label className="field-label" htmlFor={id}>
                  {f.label} {f.required && <span style={{ color: 'var(--danger)' }} aria-hidden>*</span>}
                  {f.hint && <span className="manual-tag">{f.hint}</span>}
                </label>
                <div>
                  {f.type === 'yesno' ? (
                    <select id={id} className="text-input" value={value} onChange={(e) => set(e.target.value)}>
                      <option value="">Choose...</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  ) : f.type === 'multiline' ? (
                    <textarea id={id} className="text-input" rows={2} style={{ width: '100%', resize: 'vertical' }} value={value} onChange={(e) => set(e.target.value)} />
                  ) : (
                    <input
                      id={id}
                      className="text-input"
                      style={{ width: '100%', borderColor: c.error ? 'var(--danger)' : undefined }}
                      inputMode={f.type === 'text' ? 'text' : 'decimal'}
                      value={value}
                      onChange={(e) => set(e.target.value)}
                      onBlur={() => f.type !== 'text' && value.trim() && !c.error && set(normalizeNumeric(value))}
                    />
                  )}
                  {c.error && <div style={{ color: 'var(--danger)', fontSize: 11.5, marginTop: 2 }}>{c.error}</div>}
                  {c.warning && <div style={{ color: 'var(--warning)', fontSize: 11.5, marginTop: 2 }}>{c.warning}</div>}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
