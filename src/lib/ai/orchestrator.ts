import type { AnalyzeRequest, AnalyzeResponse, AnalyzeUsage } from '../../../shared/vision';
import type { AnalysisCache } from './cache';
import type { AiRecord } from './records';

export interface AnalysisJob {
  entryId: string;
  contentKey: string;
  readBlob: () => Promise<Blob>;
}
export interface PreparedForApi {
  mimeType: AnalyzeRequest['mimeType'];
  dataBase64: string;
}
export interface RunProgress {
  total: number;
  done: number;
  failed: number;
  cached: number;
  running: number;
  usage: AnalyzeUsage & { requests: number };
}
export interface RunSummary extends RunProgress {
  aborted: boolean;
  abortReason?: string;
}
export interface RunOptions {
  jobs: AnalysisJob[];
  cache: AnalysisCache;
  cfgKey: string;
  preprocess: (blob: Blob) => Promise<PreparedForApi>;
  analyze: (req: AnalyzeRequest) => Promise<AnalyzeResponse>;
  concurrency: number;
  maxAttempts: number;
  baseDelayMs: number;
  sleep?: (ms: number) => Promise<void>;
  signal?: AbortSignal;
  onRecord: (entryId: string, record: AiRecord) => void;
  onProgress: (p: RunProgress) => void;
}

const FATAL = new Set(['not_configured', 'unauthorized', 'auth_failed']);

/**
 * Runs analysis jobs with bounded concurrency, retry with backoff for
 * transient errors, and an immediate stop on configuration/credential
 * errors (so a wrong key never burns through hundreds of failed requests).
 * Already-cached images cost nothing. Never fabricates a result.
 */
export async function runAnalysis(o: RunOptions): Promise<RunSummary> {
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const p: RunSummary = { total: o.jobs.length, done: 0, failed: 0, cached: 0, running: 0, usage: { inputTokens: 0, outputTokens: 0, requests: 0 }, aborted: false };
  const emit = () => o.onProgress({ ...p, usage: { ...p.usage } });
  let next = 0;
  emit();

  const stop = () => p.aborted || o.signal?.aborted;

  async function handle(job: AnalysisJob): Promise<void> {
    const hit = o.cache.get(job.contentKey, o.cfgKey);
    if (hit) {
      o.onRecord(job.entryId, { status: 'ok', analysis: hit, fromCache: true });
      p.done++;
      p.cached++;
      return;
    }
    let prepared: PreparedForApi;
    try {
      prepared = await o.preprocess(await job.readBlob());
    } catch (e) {
      o.onRecord(job.entryId, { status: 'failed', error: { code: 'preprocess', message: (e as Error).message || 'This image could not be read or decoded.', retryable: false } });
      p.failed++;
      return;
    }
    for (let attempt = 1; attempt <= o.maxAttempts; attempt++) {
      if (stop()) return;
      p.usage.requests++;
      const res = await o.analyze({ imageId: job.entryId, mimeType: prepared.mimeType, dataBase64: prepared.dataBase64 });
      if (res.ok) {
        p.usage.inputTokens += res.usage.inputTokens;
        p.usage.outputTokens += res.usage.outputTokens;
        o.cache.set(job.contentKey, o.cfgKey, res.analysis);
        o.onRecord(job.entryId, { status: 'ok', analysis: res.analysis, fromCache: false });
        p.done++;
        return;
      }
      const err = res.error;
      if (FATAL.has(err.code)) {
        p.aborted = true;
        p.abortReason = err.message;
        o.onRecord(job.entryId, { status: 'failed', error: { code: err.code, message: err.message, retryable: false } });
        p.failed++;
        return;
      }
      if (!err.retryable || attempt === o.maxAttempts) {
        o.onRecord(job.entryId, { status: 'failed', error: { code: err.code, message: err.message, retryable: err.retryable } });
        p.failed++;
        return;
      }
      const backoff = err.retryAfterMs ?? o.baseDelayMs * 2 ** (attempt - 1) * (0.75 + Math.random() * 0.5);
      await sleep(backoff);
    }
  }

  async function worker(): Promise<void> {
    while (!stop()) {
      const i = next++;
      if (i >= o.jobs.length) return;
      p.running++;
      emit();
      try {
        await handle(o.jobs[i]);
      } finally {
        p.running--;
        emit();
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, Math.min(o.concurrency, o.jobs.length || 1)) }, worker));
  if (o.signal?.aborted && !p.aborted) {
    p.aborted = true;
    p.abortReason = 'Stopped by the operator.';
  }
  emit();
  return p;
}
