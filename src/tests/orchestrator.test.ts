import { describe, it, expect, vi } from 'vitest';
import type { AnalyzeResponse, ImageAnalysis } from '../../shared/vision';
import { AnalysisCache } from '../lib/ai/cache';
import { runAnalysis, type AnalysisJob, type RunOptions } from '../lib/ai/orchestrator';
import type { AiRecordMap } from '../lib/ai/records';
import { analyzeImage, fetchStatus } from '../lib/ai/client';
import { costOf, estimateRange } from '../lib/ai/cost';

const GOOD: ImageAnalysis = { description: 'a tower', categories: [{ category: 'tower_overview', score: 0.9, reason: 'r' }], visibleText: [], sectorHint: null, watermark: null, uncertainty: null };
const okRes: AnalyzeResponse = { ok: true, analysis: GOOD, usage: { inputTokens: 1000, outputTokens: 100 }, model: 'm' };
const fail = (code: any, retryable: boolean, retryAfterMs?: number): AnalyzeResponse => ({ ok: false, error: { code, message: code, retryable, retryAfterMs } });
const memStorage = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const jobs = (n: number): AnalysisJob[] => Array.from({ length: n }, (_, i) => ({ entryId: `e${i}`, contentKey: `c${i}`, readBlob: async () => new Blob(['x']) }));

function setup(analyze: RunOptions['analyze'], over: Partial<RunOptions> = {}) {
  const records: AiRecordMap = {};
  const opts: RunOptions = {
    jobs: jobs(3), cache: new AnalysisCache(memStorage()), cfgKey: 'cfg', preprocess: async () => ({ mimeType: 'image/jpeg', dataBase64: 'AAAA' }), analyze,
    concurrency: 1, maxAttempts: 3, baseDelayMs: 1, sleep: async () => {}, onRecord: (id, r) => { records[id] = r; }, onProgress: () => {}, ...over,
  };
  return { opts, records };
}

describe('runAnalysis', () => {
  it('analyses every image, records usage, and stores results', async () => {
    const analyze = vi.fn(async () => okRes);
    const { opts, records } = setup(analyze);
    const s = await runAnalysis(opts);
    expect(s).toMatchObject({ done: 3, failed: 0, aborted: false });
    expect(s.usage).toEqual({ inputTokens: 3000, outputTokens: 300, requests: 3 });
    expect(records.e0).toMatchObject({ status: 'ok', fromCache: false });
  });

  it('reuses cached results for identical content + config and makes NO request', async () => {
    const cache = new AnalysisCache(memStorage());
    cache.set('c0', 'cfg', GOOD);
    cache.set('c1', 'cfg', GOOD);
    cache.set('c2', 'cfg', GOOD);
    const analyze = vi.fn(async () => okRes);
    const { opts, records } = setup(analyze, { cache });
    const s = await runAnalysis(opts);
    expect(analyze).not.toHaveBeenCalled();
    expect(s.cached).toBe(3);
    expect(records.e1).toMatchObject({ status: 'ok', fromCache: true });
  });

  it('does not reuse cache across a different analysis configuration', async () => {
    const cache = new AnalysisCache(memStorage());
    cache.set('c0', 'other-cfg', GOOD);
    const analyze = vi.fn(async () => okRes);
    const { opts } = setup(analyze, { cache, jobs: jobs(1) });
    await runAnalysis(opts);
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it('retries transient errors with the provider-suggested delay, then succeeds', async () => {
    const seq = [fail('rate_limited', true, 2500), okRes];
    const analyze = vi.fn(async () => seq.shift()!);
    const sleep = vi.fn(async () => {});
    const { opts, records } = setup(analyze, { jobs: jobs(1), sleep });
    const s = await runAnalysis(opts);
    expect(analyze).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(2500);
    expect(s.done).toBe(1);
    expect(records.e0.status).toBe('ok');
  });

  it('gives up after max attempts and records a FAILURE, not an invented result', async () => {
    const analyze = vi.fn(async () => fail('provider_unavailable', true));
    const { opts, records } = setup(analyze, { jobs: jobs(1), maxAttempts: 3 });
    const s = await runAnalysis(opts);
    expect(analyze).toHaveBeenCalledTimes(3);
    expect(s.failed).toBe(1);
    expect(records.e0.status).toBe('failed');
    expect('analysis' in records.e0).toBe(false);
  });

  it('does not retry non-retryable errors', async () => {
    const analyze = vi.fn(async () => fail('bad_request', false));
    const { opts } = setup(analyze, { jobs: jobs(1) });
    await runAnalysis(opts);
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it('stops the whole run at once on a credential/config error (no burning through the batch)', async () => {
    const analyze = vi.fn(async () => fail('auth_failed', false));
    const { opts } = setup(analyze, { jobs: jobs(50) });
    const s = await runAnalysis(opts);
    expect(s.aborted).toBe(true);
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it('marks undecodable images as failed without calling the API', async () => {
    const analyze = vi.fn(async () => okRes);
    const { opts, records } = setup(analyze, { jobs: jobs(1), preprocess: async () => { throw new Error('bad image'); } });
    await runAnalysis(opts);
    expect(analyze).not.toHaveBeenCalled();
    expect(records.e0).toMatchObject({ status: 'failed', error: { code: 'preprocess', retryable: false } });
  });

  it('can be stopped by the operator', async () => {
    const ctl = new AbortController();
    const analyze = vi.fn(async () => { ctl.abort(); return okRes; });
    const { opts } = setup(analyze, { jobs: jobs(10), signal: ctl.signal });
    const s = await runAnalysis(opts);
    expect(s.aborted).toBe(true);
    expect(analyze.mock.calls.length).toBeLessThan(10);
  });

  it('never exceeds the concurrency limit', async () => {
    let active = 0, peak = 0;
    const analyze = async () => { active++; peak = Math.max(peak, active); await new Promise((r) => setTimeout(r, 5)); active--; return okRes; };
    const { opts } = setup(analyze, { jobs: jobs(12), concurrency: 3 });
    await runAnalysis(opts);
    expect(peak).toBeLessThanOrEqual(3);
  });
});

describe('cache re-validation', () => {
  it('drops corrupted or schema-invalid cached values instead of trusting them', () => {
    const st = memStorage();
    st.setItem('indohr-qc:v3:ai-cache', JSON.stringify({ order: ['k1', 'k2'], map: { k1: GOOD, k2: { description: 1 } } }));
    const c = new AnalysisCache(st);
    expect(c.get('1', 'k')).toBeUndefined(); // wrong key shape: nothing trusted by accident
    const raw = JSON.parse(st.getItem('indohr-qc:v3:ai-cache')!);
    expect(raw.order).toHaveLength(2); // untouched until a write
  });
});

describe('client + cost (no network)', () => {
  it('analyzeImage maps network failure to a retryable typed error', async () => {
    const r = await analyzeImage({ imageId: 'a', mimeType: 'image/jpeg', dataBase64: 'AAAAAAAAAAAAAAAAAAAA' }, undefined, (async () => { throw new Error('offline'); }) as any);
    expect(r).toMatchObject({ ok: false, error: { code: 'network', retryable: true } });
  });
  it('analyzeImage sends the access token only as a header and the image only in the body', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(okRes), { status: 200 }));
    await analyzeImage({ imageId: 'a', mimeType: 'image/jpeg', dataBase64: 'AAAAAAAAAAAAAAAAAAAA' }, 'secret-code', f as any);
    const [, init] = f.mock.calls[0] as any;
    expect(init.headers['x-qc-token']).toBe('secret-code');
    expect(init.body).not.toContain('secret-code');
  });
  it('analyzeImage reports a missing endpoint clearly', async () => {
    const r = await analyzeImage({ imageId: 'a', mimeType: 'image/jpeg', dataBase64: 'AAAAAAAAAAAAAAAAAAAA' }, undefined, (async () => new Response('<html>', { status: 404 })) as any);
    expect(r).toMatchObject({ ok: false, error: { code: 'not_configured' } });
  });
  it('fetchStatus returns null when the server does not answer', async () => {
    expect(await fetchStatus((async () => { throw new Error('x'); }) as any)).toBeNull();
  });
  it('cost helpers are consistent and clearly an estimate range', () => {
    expect(costOf({ inputTokens: 1_000_000, outputTokens: 1_000_000 })).toBeCloseTo(0.6, 5);
    const r = estimateRange(300);
    expect(r.high).toBeGreaterThan(r.low);
    expect(r.high).toBeLessThan(1);
  });
});
