import { useState } from 'react';
import { Sparkles, ShieldAlert, Loader2, RotateCcw, Square } from 'lucide-react';
import type { AiController } from './useAi';
import { estimateRange, formatUsd, costOf, PRICES } from '../../lib/ai/cost';
import { ProgressBar } from '../../components/ProgressBar';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function AiPanel({ ai }: { ai: AiController }) {
  const [confirming, setConfirming] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const st = ai.status;
  const unavailable = st === null || (st !== 'loading' && !st.configured);
  const pending = ai.imagesFor('pending').length;
  const isGemini = st !== null && st !== 'loading' && st.provider === 'gemini';
  const est = estimateRange(pending);

  return (
    <div className="panel panel-padded" style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <Sparkles size={16} color="var(--accent)" />
        <div className="section-heading" style={{ margin: 0 }}>AI image analysis</div>
      </div>

      {st === 'loading' && <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Checking whether AI analysis is available...</div>}

      {unavailable && (
        <div className="notice notice-warning" role="status">
          <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>AI analysis is unavailable.</strong>{' '}
            {st === null ? 'The application server did not answer (is it running with the /api routes?).' : st.unavailableReason}
            <div style={{ marginTop: 4 }}>You can still inspect the inventory and assign every photo manually. Nothing on this screen is an AI result.</div>
          </div>
        </div>
      )}

      {st && st !== 'loading' && st.configured && (
        <>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
            Photos are analysed by the <strong>{st.provider}</strong> vision model <span className="mono">{st.model}</span>. The AI only suggests; every selection and confirmation is yours.
          </div>

          {st.tokenRequired && (
            <div className="field-row" style={{ gridTemplateColumns: '160px 1fr' }}>
              <div className="field-label">Access code</div>
              <input className="text-input" type="password" placeholder="Required by this server" value={ai.token} onChange={(e) => ai.setToken(e.target.value)} autoComplete="off" />
            </div>
          )}
          <div className="field-row" style={{ gridTemplateColumns: '160px 1fr' }}>
            <div className="field-label">Analysis resolution</div>
            <select className="text-input" value={ai.maxEdge} onChange={(e) => ai.setMaxEdge(Number(e.target.value))} disabled={ai.running}>
              <option value={768}>768 px (cheapest, less detail)</option>
              <option value={1024}>1024 px (recommended)</option>
              <option value={1536}>1536 px (more detail, higher cost)</option>
            </select>
          </div>
          <div className="field-row" style={{ gridTemplateColumns: '160px 1fr' }}>
            <div className="field-label">Parallel requests</div>
            <select className="text-input" value={ai.concurrency} onChange={(e) => ai.setConcurrency(Number(e.target.value))} disabled={ai.running}>
              {[1, 2, 3, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: 18, margin: '12px 0', fontSize: 13, flexWrap: 'wrap' }}>
            <span>Images: <strong>{ai.counts.images}</strong></span>
            <span>Analysed: <strong style={{ color: 'var(--success)' }}>{ai.counts.analyzed}</strong></span>
            <span>Failed: <strong style={{ color: ai.counts.failed ? 'var(--danger)' : undefined }}>{ai.counts.failed}</strong></span>
            <span>Not analysed yet: <strong>{ai.counts.pending}</strong></span>
          </div>

          {ai.running && ai.progress && (
            <div style={{ marginBottom: 12 }}>
              <ProgressBar value={ai.progress.done + ai.progress.failed} max={Math.max(ai.progress.total, 1)} />
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                {ai.progress.done + ai.progress.failed} of {ai.progress.total} processed ({ai.progress.cached} from earlier results, {ai.progress.failed} failed). Requests sent: {ai.progress.usage.requests}.
              </div>
            </div>
          )}

          {ai.summary?.aborted && (
            <div className="notice notice-danger" role="alert">
              <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Analysis stopped.</strong> {ai.summary.abortReason}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {!ai.running ? (
              <>
                <button className="btn btn-primary" disabled={pending === 0} onClick={() => setConfirming(true)}>
                  <Sparkles size={14} /> Analyse {pending} image{pending === 1 ? '' : 's'} with AI
                </button>
                {ai.counts.failed > 0 && (
                  <button className="btn" onClick={() => ai.start('failed')}>
                    <RotateCcw size={14} /> Retry {ai.counts.failed} failed
                  </button>
                )}
                <button
                  className="btn btn-sm"
                  disabled={testing}
                  onClick={async () => {
                    setTesting(true);
                    setTestMsg(await ai.testConnection());
                    setTesting(false);
                  }}
                >
                  {testing ? <Loader2 size={13} className="spin" /> : null} Test connection
                </button>
              </>
            ) : (
              <button className="btn btn-danger-outline" onClick={ai.cancel}>
                <Square size={13} /> Stop
              </button>
            )}
          </div>
          {testMsg && <div style={{ fontSize: 12.5, marginTop: 8, color: 'var(--text-secondary)' }}>{testMsg}</div>}

          {ai.summary && !ai.summary.aborted && (
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 10 }}>
              Last run: {ai.summary.done} done, {ai.summary.failed} failed. Reported usage: {ai.summary.usage.inputTokens.toLocaleString()} input + {ai.summary.usage.outputTokens.toLocaleString()} output tokens
              {isGemini ? ' (quota use; billing depends on the Google AI Studio project tier).' : `, about ${formatUsd(costOf(ai.summary.usage))} at list price (estimate).`}
            </div>
          )}
        </>
      )}

      {confirming && (
        <ConfirmDialog
          title="Send images to the AI provider?"
          confirmLabel={`Send ${pending} image${pending === 1 ? '' : 's'}`}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            ai.start('pending');
          }}
        >
          <p style={{ marginTop: 0 }}>
            <strong>{pending}</strong> photo{pending === 1 ? '' : 's'} will be resized to at most {ai.maxEdge} px and sent through this application's server to the AI provider for analysis.
          </p>
          {isGemini ? (
            <div className="notice notice-warning" role="note">
              <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Gemini Free Tier privacy and quota warning.</strong> Google may use content submitted on its unpaid tier to improve products, and human reviewers may process it. Use only synthetic or explicitly non-confidential images for this test. Never send internal site photos, personal data, or confidential material. Free quota is limited; if this project is billed or configured for a paid tier, charges may apply.
                <ul style={{ paddingLeft: 18, marginBottom: 0 }}>
                  <li>No reliable per-image price estimate is available for this configuration; check Google AI Studio usage and quota.</li>
                  <li>Only the resized image is sent. The ZIP, file name, PDFs, spreadsheets, and typed ATP fields are not sent.</li>
                  <li>Photos analysed before (same file content and model) are reused from the local cache.</li>
                </ul>
              </div>
            </div>
          ) : (
            <ul style={{ paddingLeft: 18 }}>
              <li>Rough cost range: <strong>{formatUsd(est.low)} to {formatUsd(est.high)}</strong>. This is an estimate based on list prices of {PRICES.checked}; actual usage is shown afterwards.</li>
              <li>Sent: the resized image only. Not sent: the ZIP, file names, PDFs, spreadsheets, or anything you typed.</li>
              <li>Photos analysed before (same file content) are reused and cost nothing.</li>
            </ul>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
