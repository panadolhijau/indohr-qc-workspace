// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { handleAnalyze, handleStatus, MAX_BASE64_CHARS } from '../../server/vision/handler';
import { buildAnthropicBody } from '../../server/vision/anthropic';
import type { AnalyzeResponse, ImageAnalysis, StatusResponse } from '../../shared/vision';

const KEY = 'sk-ant-TEST-SECRET-KEY-123456';
const GOOD: ImageAnalysis = { description: 'a lattice tower', categories: [{ category: 'tower_overview', score: 0.93, reason: 'full tower visible' }], visibleText: [], sectorHint: null, watermark: null, uncertainty: null };
const BODY = { imageId: 'e1', mimeType: 'image/jpeg', dataBase64: 'A'.repeat(64) };
const req = (body: unknown, headers: Record<string, string> = {}, method = 'POST') =>
  new Request('http://x/api/analyze', { method, headers: { 'content-type': 'application/json', ...headers }, body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
const providerOk = (input: unknown = GOOD, usage = { input_tokens: 1800, output_tokens: 210 }) =>
  vi.fn(async () => new Response(JSON.stringify({ model: 'claude-haiku-5-5', content: [{ type: 'tool_use', name: 'report_image_analysis', input }], usage }), { status: 200 }));
const json = async (r: Response) => (await r.json()) as AnalyzeResponse;

describe('GET /api/status', () => {
  it('starts without credentials and says AI analysis is unavailable (no secrets in the answer)', async () => {
    const r = handleStatus({});
    const s = (await r.json()) as StatusResponse;
    expect(s.configured).toBe(false);
    expect(s.unavailableReason).toMatch(/ANTHROPIC_API_KEY/);
    expect(JSON.stringify(s)).not.toMatch(/sk-/);
  });
  it('reports configured when a key exists, without revealing it', async () => {
    const s = (await handleStatus({ ANTHROPIC_API_KEY: KEY }).json()) as StatusResponse;
    expect(s.configured).toBe(true);
    expect(JSON.stringify(s)).not.toContain(KEY);
    expect(s.model).toBe('claude-haiku-5-5');
  });
  it('reports the selected Gemini provider without exposing its key', async () => {
    const key = 'AIza-test-gemini-secret';
    const s = (await handleStatus({ VISION_PROVIDER: 'gemini', GEMINI_API_KEY: key }).json()) as StatusResponse;
    expect(s).toMatchObject({ configured: true, provider: 'gemini', model: 'gemini-3.6-flash' });
    expect(JSON.stringify(s)).not.toContain(key);
  });
  it('reports a missing Gemini key with the correct variable name', async () => {
    const s = (await handleStatus({ VISION_PROVIDER: 'gemini' }).json()) as StatusResponse;
    expect(s).toMatchObject({ configured: false, provider: 'gemini' });
    expect(s.unavailableReason).toMatch(/GEMINI_API_KEY/);
  });
  it('a deployed server without QC_ACCESS_TOKEN refuses to be an open proxy', async () => {
    const s = (await handleStatus({ ANTHROPIC_API_KEY: KEY, VERCEL: '1' }).json()) as StatusResponse;
    expect(s.configured).toBe(false);
    expect(s.unavailableReason).toMatch(/QC_ACCESS_TOKEN/);
  });
});

describe('POST /api/analyze: configuration and access', () => {
  it('no API key: 503 not_configured, and the provider is never called', async () => {
    const f = vi.fn();
    const res = await handleAnalyze(req(BODY), {}, { fetchImpl: f as any });
    expect(res.status).toBe(503);
    expect((await json(res))).toMatchObject({ ok: false, error: { code: 'not_configured' } });
    expect(f).not.toHaveBeenCalled();
  });
  it('production without an access token is refused even if a key is set', async () => {
    const f = vi.fn();
    const res = await handleAnalyze(req(BODY), { ANTHROPIC_API_KEY: KEY, NODE_ENV: 'production' }, { fetchImpl: f as any });
    expect(res.status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });
  it('wrong or missing access token: 401 and the provider is never called', async () => {
    const f = vi.fn();
    const env = { ANTHROPIC_API_KEY: KEY, QC_ACCESS_TOKEN: 'letmein' };
    expect((await handleAnalyze(req(BODY), env, { fetchImpl: f as any })).status).toBe(401);
    expect((await handleAnalyze(req(BODY, { 'x-qc-token': 'nope' }), env, { fetchImpl: f as any })).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });
  it('correct token passes through', async () => {
    const f = providerOk();
    const res = await handleAnalyze(req(BODY, { 'x-qc-token': 'letmein' }), { ANTHROPIC_API_KEY: KEY, QC_ACCESS_TOKEN: 'letmein' }, { fetchImpl: f as any });
    expect(res.status).toBe(200);
  });
  it('rejects GET, bad JSON, wrong shape and oversized images', async () => {
    const env = { ANTHROPIC_API_KEY: KEY };
    const f = vi.fn();
    expect((await handleAnalyze(req(null, {}, 'GET'), env, { fetchImpl: f as any })).status).toBe(405);
    expect((await handleAnalyze(req('{nope'), env, { fetchImpl: f as any })).status).toBe(400);
    expect((await handleAnalyze(req({ imageId: 'x' }), env, { fetchImpl: f as any })).status).toBe(400);
    expect((await handleAnalyze(req({ ...BODY, mimeType: 'application/pdf' }), env, { fetchImpl: f as any })).status).toBe(400);
    expect((await handleAnalyze(req({ ...BODY, dataBase64: 'A'.repeat(MAX_BASE64_CHARS + 10) }), env, { fetchImpl: f as any })).status).toBe(413);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('POST /api/analyze: provider interaction (mocked, free)', () => {
  const env = { ANTHROPIC_API_KEY: KEY };

  it('uses the Gemini provider only when selected and configured', async () => {
    const key = 'AIza-test-gemini-secret';
    const f = vi.fn(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(GOOD) }] } }],
      usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 120 },
    }), { status: 200 }));
    const res = await handleAnalyze(req(BODY), { VISION_PROVIDER: 'gemini', GEMINI_API_KEY: key }, { fetchImpl: f });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(key);
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({ ok: true, analysis: GOOD, usage: { inputTokens: 1000, outputTokens: 120 } });
  });

  it('requires an access token for a Gemini deployment too', async () => {
    const f = vi.fn();
    const res = await handleAnalyze(req(BODY), { VISION_PROVIDER: 'gemini', GEMINI_API_KEY: 'AIza-test', VERCEL: '1' }, { fetchImpl: f });
    expect(res.status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });

  it('sends the key only to the provider, in a header; sends only the image; thinking off; forced tool; no file name', async () => {
    const f = providerOk();
    await handleAnalyze(req({ ...BODY, imageId: 'e7' }), env, { fetchImpl: f as any });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect((init.headers as any)['x-api-key']).toBe(KEY);
    const body = JSON.parse(init.body as string);
    expect(body.thinking).toEqual({ type: 'disabled' });
    expect(body.output_config).toEqual({ effort: 'low' });
    expect(body.tool_choice).toEqual({ type: 'tool', name: 'report_image_analysis' });
    expect(body.messages[0].content[0]).toMatchObject({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg' } });
    expect(JSON.stringify(body)).not.toContain(KEY); // key is not in the payload
    expect(body.tools[0].input_schema.properties).toHaveProperty('categories');
  });

  it('returns the validated analysis and the usage the provider reported', async () => {
    const r = await json(await handleAnalyze(req(BODY), env, { fetchImpl: providerOk() as any }));
    expect(r).toMatchObject({ ok: true, analysis: { description: 'a lattice tower' }, usage: { inputTokens: 1800, outputTokens: 210 } });
  });

  it('NEVER leaks the API key in any response, success or failure', async () => {
    for (const f of [providerOk(), vi.fn(async () => new Response(JSON.stringify({ error: { message: `invalid key ${KEY}` } }), { status: 401 }))]) {
      const res = await handleAnalyze(req(BODY), env, { fetchImpl: f as any });
      expect(JSON.stringify([...res.headers.entries()]) + (await res.text())).not.toContain(KEY);
    }
  });

  it('a response without the structured result is reported as malformed, not turned into a classification', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: 'text', text: 'It is a tower!' }], usage: {} }), { status: 200 }));
    const r = await json(await handleAnalyze(req(BODY), env, { fetchImpl: f as any }));
    expect(r).toMatchObject({ ok: false, error: { code: 'malformed_response', retryable: true } });
    expect('analysis' in r).toBe(false);
  });

  it('a structured result that violates the schema is rejected (e.g. unknown category)', async () => {
    const bad = { ...GOOD, categories: [{ category: 'definitely_a_tower', score: 1, reason: 'x' }] };
    const r = await json(await handleAnalyze(req(BODY), env, { fetchImpl: providerOk(bad) as any }));
    expect(r).toMatchObject({ ok: false, error: { code: 'malformed_response' } });
  });

  it('maps provider 429 to rate_limited with the retry-after delay', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 429, headers: { 'retry-after': '3' } }));
    const res = await handleAnalyze(req(BODY), env, { fetchImpl: f as any });
    expect(res.status).toBe(429);
    expect(await json(res)).toMatchObject({ ok: false, error: { code: 'rate_limited', retryAfterMs: 3000, retryable: true } });
  });
  it('maps 401/403 to auth_failed (not retryable) and 5xx to provider_unavailable (retryable)', async () => {
    const mk = (status: number) => vi.fn(async () => new Response('{}', { status }));
    expect(await json(await handleAnalyze(req(BODY), env, { fetchImpl: mk(401) as any }))).toMatchObject({ error: { code: 'auth_failed', retryable: false } });
    expect(await json(await handleAnalyze(req(BODY), env, { fetchImpl: mk(529) as any }))).toMatchObject({ error: { code: 'provider_unavailable', retryable: true } });
  });
  it('maps provider 400 to bad_request and surfaces a short provider message', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'output_config.effort is not supported with this model' } }), { status: 400 }));
    const r = await json(await handleAnalyze(req(BODY), env, { fetchImpl: f as any }));
    expect(r).toMatchObject({ ok: false, error: { code: 'bad_request', retryable: false } });
    expect((r as any).error.message).toMatch(/effort/);
  });
  it('maps a network failure to a retryable error', async () => {
    const f = vi.fn(async () => { throw new Error('ECONNRESET'); });
    expect(await json(await handleAnalyze(req(BODY), env, { fetchImpl: f as any }))).toMatchObject({ error: { code: 'network', retryable: true } });
  });
});

describe('request builder', () => {
  it('has the exact shape documented in docs/DATA_HANDLING_AND_COST.md', () => {
    const b = buildAnthropicBody('claude-haiku-5-5', { imageId: 'i', mimeType: 'image/png', dataBase64: 'A'.repeat(32) }) as any;
    expect(Object.keys(b).sort()).toEqual(['max_tokens', 'messages', 'model', 'output_config', 'system', 'thinking', 'tool_choice', 'tools']);
    expect(b.system).toMatch(/ID card/);
  });
});
