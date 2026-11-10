import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type JSZip from 'jszip';
import type { StatusResponse } from '../../../shared/vision';
import type { InventoryEntry } from '../../types';
import { AnalysisCache, configKey, contentKey } from '../../lib/ai/cache';
import { analyzeImage, fetchStatus } from '../../lib/ai/client';
import { runAnalysis, type RunProgress, type RunSummary, type PreparedForApi } from '../../lib/ai/orchestrator';
import type { AiRecordMap } from '../../lib/ai/records';
import { readEntryBlob } from '../../lib/zip/readEntry';
import { prepareForAnalysis } from '../../lib/image/canvas';

export type AnalysisScope = 'pending' | 'failed';

export interface AiController {
  status: StatusResponse | null | 'loading';
  records: AiRecordMap;
  progress: RunProgress | null;
  summary: RunSummary | null;
  running: boolean;
  token: string;
  setToken: (t: string) => void;
  maxEdge: number;
  setMaxEdge: (n: number) => void;
  concurrency: number;
  setConcurrency: (n: number) => void;
  start: (scope: AnalysisScope) => void;
  cancel: () => void;
  testConnection: () => Promise<string>;
  /** Counts used by the panel. */
  counts: { images: number; analyzed: number; failed: number; pending: number };
  imagesFor: (scope: AnalysisScope) => InventoryEntry[];
}

const TOKEN_KEY = 'indohr-qc:v3:access-token';

export function useAi(zip: JSZip | undefined, entries: InventoryEntry[], opts?: { preprocess?: (b: Blob, edge: number) => Promise<PreparedForApi>; baseDelayMs?: number }): AiController {
  const [status, setStatus] = useState<StatusResponse | null | 'loading'>('loading');
  const [records, setRecords] = useState<AiRecordMap>({});
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [running, setRunning] = useState(false);
  const [token, setTokenState] = useState(() => (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(TOKEN_KEY) ?? '' : ''));
  const [maxEdge, setMaxEdge] = useState(1024);
  const [concurrency, setConcurrency] = useState(3);
  const abortRef = useRef<AbortController | null>(null);
  const cache = useMemo(() => new AnalysisCache(), []);
  const images = useMemo(() => entries.filter((e) => e.kind === 'image'), [entries]);
  const model = status && status !== 'loading' ? status.model : '';
  const cfg = useMemo(() => configKey(model || 'unknown', maxEdge), [model, maxEdge]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    fetchStatus().then((s) => !cancelled && setStatus(s));
    return () => {
      cancelled = true;
    };
  }, []);

  // Local-only: reuse earlier analysis of byte-identical images (no network).
  useEffect(() => {
    setRecords({});
    setProgress(null);
    setSummary(null);
  }, [entries]);
  useEffect(() => {
    if (!model) return;
    setRecords((prev) => {
      const next = { ...prev };
      for (const e of images) {
        if (next[e.id]?.status === 'ok') continue;
        const hit = cache.get(contentKey(e), cfg);
        if (hit) next[e.id] = { status: 'ok', analysis: hit, fromCache: true };
      }
      return next;
    });
  }, [images, cache, cfg, model]);

  const setToken = useCallback((t: string) => {
    setTokenState(t);
    try {
      sessionStorage.setItem(TOKEN_KEY, t);
    } catch {
      /* ignore */
    }
  }, []);

  const imagesFor = useCallback(
    (scope: AnalysisScope) => images.filter((e) => (scope === 'failed' ? records[e.id]?.status === 'failed' : records[e.id]?.status !== 'ok')),
    [images, records],
  );

  const start = useCallback(
    (scope: AnalysisScope) => {
      if (!zip || running) return;
      const targets = imagesFor(scope);
      if (!targets.length) return;
      const ctl = new AbortController();
      abortRef.current = ctl;
      setRunning(true);
      setSummary(null);
      const pre = opts?.preprocess ?? prepareForAnalysis;
      runAnalysis({
        jobs: targets.map((e) => ({ entryId: e.id, contentKey: contentKey(e), readBlob: () => readEntryBlob(zip, e.path, e.extension) })),
        cache,
        cfgKey: cfg,
        preprocess: (b) => pre(b, maxEdge),
        analyze: (req) => analyzeImage(req, token || undefined),
        concurrency,
        maxAttempts: 4,
        baseDelayMs: opts?.baseDelayMs ?? 1500,
        signal: ctl.signal,
        onRecord: (id, rec) => setRecords((prev) => ({ ...prev, [id]: rec })),
        onProgress: setProgress,
      })
        .then(setSummary)
        .finally(() => setRunning(false));
    },
    [zip, running, imagesFor, cache, cfg, maxEdge, token, concurrency, opts],
  );

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  const testConnection = useCallback(async () => {
    try {
      const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 120 });
      const ctx = canvas.getContext('2d')!;
      const g = ctx.createLinearGradient(0, 0, 160, 120);
      g.addColorStop(0, '#2b6cb0');
      g.addColorStop(1, '#edf2f7');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 160, 120);
      const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), 'image/jpeg', 0.8));
      const p = await (opts?.preprocess ?? prepareForAnalysis)(blob, 160);
      const res = await analyzeImage({ imageId: 'connection-test', ...p }, token || undefined);
      return res.ok ? `Connection works (model: ${res.model}). That test used about ${res.usage.inputTokens + res.usage.outputTokens} tokens.` : `Test failed: ${res.error.message}`;
    } catch (e) {
      return `Test could not run: ${(e as Error).message}`;
    }
  }, [token, opts]);

  const counts = useMemo(() => {
    let analyzed = 0;
    let failed = 0;
    for (const e of images) {
      const r = records[e.id];
      if (r?.status === 'ok') analyzed++;
      else if (r?.status === 'failed') failed++;
    }
    return { images: images.length, analyzed, failed, pending: images.length - analyzed - failed };
  }, [images, records]);

  return { status, records, progress, summary, running, token, setToken, maxEdge, setMaxEdge, concurrency, setConcurrency, start, cancel, testConnection, counts, imagesFor };
}
