// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { buildGeminiBody, createGeminiProvider, DEFAULT_GEMINI_MODEL, GEMINI_URL } from '../../server/vision/gemini';
import type { ImageAnalysis } from '../../shared/vision';

const KEY = 'AIzaSy-test-key-123456789';
const REQUEST = { imageId: 'test-image', mimeType: 'image/jpeg' as const, dataBase64: 'A'.repeat(64) };
const ANALYSIS: ImageAnalysis = {
  description: 'A lattice tower',
  categories: [{ category: 'tower_overview', score: 0.9, reason: 'The full tower is visible.' }],
  visibleText: [],
  sectorHint: null,
  watermark: null,
  uncertainty: null,
};

const response = (analysis: unknown = ANALYSIS, usageMetadata = { promptTokenCount: 1200, candidatesTokenCount: 180 }) =>
  new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify(analysis) }] } }],
    usageMetadata,
  }), { status: 200 });

describe('Gemini provider', () => {
  it('builds a structured image request without including the API key', () => {
    const body = buildGeminiBody(REQUEST);
    const serialized = JSON.stringify(body);

    expect(body.systemInstruction).toBeDefined();
    expect(body.generationConfig).toMatchObject({ responseMimeType: 'application/json', maxOutputTokens: 1024 });
    expect(serialized).toContain('"mimeType":"image/jpeg"');
    expect(serialized).toContain('"data":"' + REQUEST.dataBase64 + '"');
    expect(serialized).toContain('"tower_overview"');
    expect(serialized).not.toContain(KEY);
  });

  it('sends the API key in its header and validates the structured result', async () => {
    const fetchImpl = vi.fn(async () => response());
    const provider = createGeminiProvider({ apiKey: KEY, fetchImpl });
    const result = await provider.analyze(REQUEST);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];

    expect(url).toBe(`${GEMINI_URL}/${DEFAULT_GEMINI_MODEL}:generateContent`);
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY);
    expect(JSON.stringify(init.body)).not.toContain(KEY);
    expect(result).toMatchObject({
      ok: true,
      analysis: { description: 'A lattice tower' },
      usage: { inputTokens: 1200, outputTokens: 180 },
      model: DEFAULT_GEMINI_MODEL,
    });
  });

  it('rejects invalid structured output rather than inventing a classification', async () => {
    const provider = createGeminiProvider({
      apiKey: KEY,
      fetchImpl: vi.fn(async () => response({ ...ANALYSIS, categories: [{ category: 'made_up', score: 2, reason: 'x' }] })),
    });

    expect(await provider.analyze(REQUEST)).toMatchObject({ ok: false, error: { code: 'malformed_response' } });
  });

  it('maps quota exhaustion, bad requests, and invalid keys to typed errors', async () => {
    const make = (status: number) => createGeminiProvider({
      apiKey: KEY,
      fetchImpl: vi.fn(async () => new Response(JSON.stringify({ error: { message: 'provider detail' } }), { status })),
    });

    expect(await make(429).analyze(REQUEST)).toMatchObject({ ok: false, error: { code: 'rate_limited', retryable: true } });
    expect(await make(400).analyze(REQUEST)).toMatchObject({ ok: false, error: { code: 'bad_request', retryable: false } });
    expect(await make(403).analyze(REQUEST)).toMatchObject({ ok: false, error: { code: 'auth_failed', retryable: false } });
  });
});
