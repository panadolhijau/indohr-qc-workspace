import type { AnalyzeErrorCode, AnalyzeRequest, AnalyzeUsage, ImageAnalysis } from '../../shared/vision.js';

export type ProviderResult =
  | { ok: true; analysis: ImageAnalysis; usage: AnalyzeUsage; model: string }
  | { ok: false; error: { code: AnalyzeErrorCode; message: string; retryAfterMs?: number; retryable: boolean } };

/**
 * A vision provider turns ONE image into a validated ImageAnalysis.
 * To switch vendors, implement this interface (see anthropic.ts) and
 * register it in providers.ts -- nothing in the UI or ranking code depends
 * on a specific vendor.
 */
export interface VisionProvider {
  readonly id: string;
  readonly model: string;
  analyze(req: AnalyzeRequest, opts?: { signal?: AbortSignal }): Promise<ProviderResult>;
}

export type Env = Record<string, string | undefined>;
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;
