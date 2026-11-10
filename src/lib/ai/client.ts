import type { AnalyzeRequest, AnalyzeResponse, StatusResponse } from '../../../shared/vision';

export async function fetchStatus(fetchImpl: typeof fetch = fetch): Promise<StatusResponse | null> {
  try {
    const res = await fetchImpl('/api/status', { headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    return (await res.json()) as StatusResponse;
  } catch {
    return null;
  }
}

/** Never throws: every failure is returned as a typed error so the caller can decide to retry. */
export async function analyzeImage(req: AnalyzeRequest, token: string | undefined, fetchImpl: typeof fetch = fetch): Promise<AnalyzeResponse> {
  try {
    const res = await fetchImpl('/api/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { 'x-qc-token': token } : {}) },
      body: JSON.stringify(req),
    });
    const text = await res.text();
    try {
      return JSON.parse(text) as AnalyzeResponse;
    } catch {
      return {
        ok: false,
        error: {
          code: res.status === 404 ? 'not_configured' : 'internal',
          message: res.status === 404 ? 'The analysis endpoint was not found (is the server running with the /api routes?).' : `Unexpected server response (HTTP ${res.status}).`,
          retryable: false,
        },
      };
    }
  } catch {
    return { ok: false, error: { code: 'network', message: 'Could not reach the application server.', retryable: true } };
  }
}
