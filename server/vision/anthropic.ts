import { z } from 'zod';
import { ImageAnalysisSchema, type AnalyzeRequest } from '../../shared/vision.js';
import { SYSTEM_PROMPT, USER_PROMPT } from './prompt.js';
import type { FetchLike, ProviderResult, VisionProvider } from './provider.js';

export const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
export const DEFAULT_ANTHROPIC_MODEL = 'claude-haiku-5-5';
const TOOL_NAME = 'report_image_analysis';

/** JSON schema for the tool, generated from the SAME zod schema used to validate the answer. */
function toolInputSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(ImageAnalysisSchema) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
}

/**
 * Builds the Messages API body. Exported so tests can assert on the exact
 * request shape without calling the network.
 *
 * Why these settings (see docs/DATA_HANDLING_AND_COST.md):
 * - Claude Haiku 5.5 has adaptive thinking ON by default and bills thinking
 *   as output tokens. Image classification does not need it, so thinking is
 *   disabled and effort is "low" to keep cost and latency down.
 * - A forced tool call gives schema-shaped JSON; we still validate it with
 *   zod because the model's output is untrusted data.
 */
export function buildAnthropicBody(model: string, req: AnalyzeRequest): Record<string, unknown> {
  return {
    model,
    max_tokens: 1024,
    thinking: { type: 'disabled' },
    output_config: { effort: 'low' },
    system: SYSTEM_PROMPT,
    tools: [
      {
        name: TOOL_NAME,
        description: 'Report the visual analysis of the image.',
        input_schema: toolInputSchema(),
      },
    ],
    tool_choice: { type: 'tool', name: TOOL_NAME },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: req.mimeType, data: req.dataBase64 } },
          { type: 'text', text: USER_PROMPT },
        ],
      },
    ],
  };
}

function truncate(s: string, n = 300): string {
  return s.length > n ? `${s.slice(0, n)}...` : s;
}

export function createAnthropicProvider(opts: { apiKey: string; model?: string; fetchImpl?: FetchLike; timeoutMs?: number }): VisionProvider {
  const model = opts.model || DEFAULT_ANTHROPIC_MODEL;
  const doFetch: FetchLike = opts.fetchImpl ?? ((url, init) => fetch(url, init));
  const timeoutMs = opts.timeoutMs ?? 40_000;

  return {
    id: 'anthropic',
    model,
    async analyze(req, o): Promise<ProviderResult> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      o?.signal?.addEventListener('abort', () => controller.abort());
      let res: Response;
      try {
        res = await doFetch(ANTHROPIC_URL, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': opts.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify(buildAnthropicBody(model, req)),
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
      }

      if (!res.ok) return mapHttpError(res);

      let json: any;
      try {
        json = await res.json();
      } catch {
        return { ok: false, error: { code: 'malformed_response', message: 'Provider returned a non-JSON response.', retryable: true } };
      }

      const toolUse = Array.isArray(json?.content) ? json.content.find((b: any) => b?.type === 'tool_use' && b?.name === TOOL_NAME) : undefined;
      if (!toolUse) {
        return {
          ok: false,
          error: { code: 'malformed_response', message: 'Provider did not return the expected structured result.', retryable: true },
        };
      }
      const parsed = ImageAnalysisSchema.safeParse(toolUse.input);
      if (!parsed.success) {
        return {
          ok: false,
          error: { code: 'malformed_response', message: 'Provider result did not match the expected structure.', retryable: true },
        };
      }
      return {
        ok: true,
        analysis: parsed.data,
        usage: { inputTokens: Number(json?.usage?.input_tokens) || 0, outputTokens: Number(json?.usage?.output_tokens) || 0 },
        model: typeof json?.model === 'string' ? json.model : model,
      };
    },
  };
}

async function mapHttpError(res: Response): Promise<ProviderResult> {
  let detail = '';
  try {
    const j: any = await res.json();
    detail = typeof j?.error?.message === 'string' ? j.error.message : '';
  } catch {
    /* ignore */
  }
  const status = res.status;
  if (status === 401 || status === 403) {
    return { ok: false, error: { code: 'auth_failed', message: 'The AI provider rejected the API key. Check ANTHROPIC_API_KEY on the server.', retryable: false } };
  }
  if (status === 429) {
    const ra = Number(res.headers.get('retry-after'));
    return {
      ok: false,
      error: { code: 'rate_limited', message: 'AI provider rate limit reached.', retryAfterMs: Number.isFinite(ra) && ra > 0 ? ra * 1000 : undefined, retryable: true },
    };
  }
  if (status === 400 || status === 413 || status === 422) {
    return {
      ok: false,
      error: { code: 'bad_request', message: `The AI provider rejected the request${detail ? `: ${truncate(detail)}` : '.'}`, retryable: false },
    };
  }
  return {
    ok: false,
    error: { code: 'provider_unavailable', message: `The AI provider is temporarily unavailable (HTTP ${status}).`, retryable: true },
  };
}
