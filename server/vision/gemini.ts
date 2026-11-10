import { ImageAnalysisSchema, VISUAL_CATEGORIES, type AnalyzeRequest } from '../../shared/vision.js';
import { SYSTEM_PROMPT, USER_PROMPT } from './prompt.js';
import type { FetchLike, ProviderResult, VisionProvider } from './provider.js';

export const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash';

function analysisResponseSchema(): Record<string, unknown> {
  const nullableString = { type: 'STRING', nullable: true };
  return {
    type: 'OBJECT',
    properties: {
      description: { type: 'STRING' },
      categories: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            category: { type: 'STRING', enum: [...VISUAL_CATEGORIES] },
            score: { type: 'NUMBER' },
            reason: { type: 'STRING' },
          },
          required: ['category', 'score', 'reason'],
        },
      },
      visibleText: { type: 'ARRAY', items: { type: 'STRING' } },
      sectorHint: { type: 'INTEGER', nullable: true },
      watermark: {
        type: 'OBJECT',
        nullable: true,
        properties: {
          siteId: nullableString,
          azimuthDegrees: { type: 'NUMBER', nullable: true },
        },
        required: ['siteId', 'azimuthDegrees'],
      },
      uncertainty: nullableString,
    },
    required: ['description', 'categories', 'visibleText', 'sectorHint', 'watermark', 'uncertainty'],
  };
}

export function buildGeminiBody(req: AnalyzeRequest): Record<string, unknown> {
  return {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType: req.mimeType, data: req.dataBase64 } },
          { text: USER_PROMPT },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: analysisResponseSchema(),
      maxOutputTokens: 1024,
      temperature: 0.1,
    },
  };
}

export function createGeminiProvider(opts: { apiKey: string; model?: string; fetchImpl?: FetchLike; timeoutMs?: number }): VisionProvider {
  const model = opts.model || DEFAULT_GEMINI_MODEL;
  const doFetch: FetchLike = opts.fetchImpl ?? ((url, init) => fetch(url, init));
  const timeoutMs = opts.timeoutMs ?? 40_000;

  return {
    id: 'gemini',
    model,
    async analyze(req, o): Promise<ProviderResult> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const abort = () => controller.abort();
      o?.signal?.addEventListener('abort', abort, { once: true });

      let res: Response;
      try {
        res = await doFetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-goog-api-key': opts.apiKey,
          },
          body: JSON.stringify(buildGeminiBody(req)),
          signal: controller.signal,
        });
      } catch (err) {
        const aborted = (err as Error)?.name === 'AbortError';
        return {
          ok: false,
          error: {
            code: aborted ? 'timeout' : 'network',
            message: aborted ? 'The AI provider took too long to respond.' : 'Could not reach the AI provider (network error).',
            retryable: true,
          },
        };
      } finally {
        clearTimeout(timer);
        o?.signal?.removeEventListener('abort', abort);
      }

      if (!res.ok) return mapHttpError(res, opts.apiKey);

      let json: unknown;
      try {
        json = await res.json();
      } catch {
        return { ok: false, error: { code: 'malformed_response', message: 'Provider returned a non-JSON response.', retryable: true } };
      }

      const candidate = (json as { candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> } }> })?.candidates?.[0];
      const text = candidate?.content?.parts?.find((part) => typeof part.text === 'string')?.text;
      if (typeof text !== 'string') {
        return { ok: false, error: { code: 'malformed_response', message: 'Provider did not return the expected structured result.', retryable: true } };
      }

      let rawAnalysis: unknown;
      try {
        rawAnalysis = JSON.parse(text);
      } catch {
        return { ok: false, error: { code: 'malformed_response', message: 'Provider returned invalid JSON.', retryable: true } };
      }

      const parsed = ImageAnalysisSchema.safeParse(rawAnalysis);
      if (!parsed.success) {
        return { ok: false, error: { code: 'malformed_response', message: 'Provider result did not match the expected structure.', retryable: true } };
      }

      const usage = (json as { usageMetadata?: { promptTokenCount?: unknown; candidatesTokenCount?: unknown } }).usageMetadata;
      return {
        ok: true,
        analysis: parsed.data,
        usage: {
          inputTokens: Number(usage?.promptTokenCount) || 0,
          outputTokens: Number(usage?.candidatesTokenCount) || 0,
        },
        model,
      };
    },
  };
}

async function mapHttpError(res: Response, apiKey: string): Promise<ProviderResult> {
  let detail = '';
  try {
    const body = (await res.json()) as { error?: { message?: unknown } };
    detail = typeof body.error?.message === 'string' ? body.error.message.replaceAll(apiKey, '[redacted]').slice(0, 300) : '';
  } catch {
    // Error details are optional; the HTTP status still identifies the failure.
  }

  if (res.status === 401 || res.status === 403) {
    return { ok: false, error: { code: 'auth_failed', message: 'The AI provider rejected the API key. Check GEMINI_API_KEY on the server.', retryable: false } };
  }
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get('retry-after'));
    return {
      ok: false,
      error: {
        code: 'rate_limited',
        message: 'AI provider quota or rate limit reached.',
        retryAfterMs: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : undefined,
        retryable: true,
      },
    };
  }
  if (res.status === 400 || res.status === 404 || res.status === 413 || res.status === 422) {
    return {
      ok: false,
      error: { code: 'bad_request', message: `The AI provider rejected the request${detail ? `: ${detail}` : '.'}`, retryable: false },
    };
  }
  return { ok: false, error: { code: 'provider_unavailable', message: `The AI provider is temporarily unavailable (HTTP ${res.status}).`, retryable: true } };
}
