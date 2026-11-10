import { AnalyzeRequestSchema, type AnalyzeResponse, type StatusResponse } from '../../shared/vision.js';
import { createAnthropicProvider, DEFAULT_ANTHROPIC_MODEL } from './anthropic.js';
import type { Env, FetchLike, VisionProvider } from './provider.js';

export const APP_VERSION = '0.3.1';
/** Vercel request bodies are capped at ~4.5MB; images are resized client-side so this is a generous ceiling. */
export const MAX_BASE64_CHARS = 3_000_000;
export const MAX_BODY_CHARS = MAX_BASE64_CHARS + 2_000;

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}

function isProduction(env: Env): boolean {
  return env.VERCEL === '1' || env.NODE_ENV === 'production';
}

/** Constant-time-ish string comparison to avoid trivial timing leaks on the access token. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Why AI analysis cannot run right now, or undefined if it can. Never reveals secret values. */
function unavailableReason(env: Env): string | undefined {
  if (!env.ANTHROPIC_API_KEY) return 'No API key is configured on the server (ANTHROPIC_API_KEY). AI analysis is unavailable; you can still review images manually.';
  if (isProduction(env) && !env.QC_ACCESS_TOKEN) {
    return 'QC_ACCESS_TOKEN is not set. For safety, a deployed server refuses to forward images to the AI provider without an access token.';
  }
  return undefined;
}

export function handleStatus(env: Env): Response {
  const reason = unavailableReason(env);
  const body: StatusResponse = {
    configured: !reason,
    provider: 'anthropic',
    model: env.ANTHROPIC_MODEL || DEFAULT_ANTHROPIC_MODEL,
    tokenRequired: !!env.QC_ACCESS_TOKEN,
    unavailableReason: reason,
    version: APP_VERSION,
  };
  return json(body);
}

export interface HandlerDeps {
  fetchImpl?: FetchLike;
  /** Test hook: supply a provider instead of constructing the real one. */
  provider?: VisionProvider;
}

function fail(code: Extract<AnalyzeResponse, { ok: false }>['error']['code'], message: string, status: number, retryable = false): Response {
  return json({ ok: false, error: { code, message, retryable } } satisfies AnalyzeResponse, status);
}

export async function handleAnalyze(request: Request, env: Env, deps: HandlerDeps = {}): Promise<Response> {
  if (request.method !== 'POST') return fail('bad_request', 'Use POST.', 405);

  const reason = unavailableReason(env);
  if (reason && !deps.provider) return fail('not_configured', reason, 503);

  if (env.QC_ACCESS_TOKEN) {
    const supplied = request.headers.get('x-qc-token') ?? '';
    if (!safeEqual(supplied, env.QC_ACCESS_TOKEN)) {
      return fail('unauthorized', 'Missing or incorrect access token.', 401);
    }
  }

  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_CHARS) return fail('payload_too_large', 'Image is too large. Lower the analysis resolution.', 413);

  let text: string;
  try {
    text = await request.text();
  } catch {
    return fail('bad_request', 'Could not read request body.', 400);
  }
  if (text.length > MAX_BODY_CHARS) return fail('payload_too_large', 'Image is too large. Lower the analysis resolution.', 413);

  let parsed;
  try {
    parsed = AnalyzeRequestSchema.safeParse(JSON.parse(text));
  } catch {
    return fail('bad_request', 'Request body is not valid JSON.', 400);
  }
  if (!parsed.success) return fail('bad_request', 'Request did not match the expected format.', 400);
  if (parsed.data.dataBase64.length > MAX_BASE64_CHARS) return fail('payload_too_large', 'Image is too large. Lower the analysis resolution.', 413);

  const provider =
    deps.provider ?? createAnthropicProvider({ apiKey: env.ANTHROPIC_API_KEY!, model: env.ANTHROPIC_MODEL, fetchImpl: deps.fetchImpl });

  // NOTE: never log the image, the key, or the token. Only the outcome code is useful for debugging.
  const result = await provider.analyze(parsed.data);
  if (result.ok) return json({ ok: true, analysis: result.analysis, usage: result.usage, model: result.model } satisfies AnalyzeResponse);

  const e = result.error;
  const httpStatus: Record<string, number> = {
    auth_failed: 502,
    rate_limited: 429,
    provider_unavailable: 503,
    bad_request: 400,
    malformed_response: 502,
    timeout: 504,
    network: 502,
  };
  return json({ ok: false, error: e } satisfies AnalyzeResponse, httpStatus[e.code] ?? 500, e.retryAfterMs ? { 'retry-after': String(Math.ceil(e.retryAfterMs / 1000)) } : {});
}
