import type { TemplateIssue } from './docx/template';

/**
 * Plain-text report about a template that does not match the mapping. It contains only structure
 * (table/row/cell positions, label text, counts): no photos, no field values, no personal data.
 * The operator can paste it to whoever maintains the mapping.
 */
export function formatTemplateReport(o: { fileName: string; appVersion: string; mapVersion: number; slotCount: number; issues: TemplateIssue[]; now?: Date }): string {
  const errors = o.issues.filter((i) => i.severity === 'error');
  const warnings = o.issues.filter((i) => i.severity === 'warning');
  const lines = [
    'IndoHR QC Workspace: template check report',
    `Template file: ${o.fileName}`,
    `App version: ${o.appVersion} | mapping version: ${o.mapVersion} | mapped slots: ${o.slotCount}`,
    `Checked: ${(o.now ?? new Date()).toISOString()}`,
    '',
    errors.length === 0 ? 'RESULT: the template matches the mapping.' : `RESULT: ${errors.length} problem(s). Nothing can be generated with this template until the mapping is updated.`,
  ];
  if (errors.length) lines.push('', 'PROBLEMS:', ...errors.map((i, n) => `${n + 1}. ${i.where}: ${i.message}`));
  if (warnings.length) lines.push('', 'NOTES:', ...warnings.map((i, n) => `${n + 1}. ${i.where}: ${i.message}`));
  return lines.join('\n');
}
