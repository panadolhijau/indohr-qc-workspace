// Vercel Function: POST /api/analyze
// Runs on the SERVER. The API key lives only in Vercel environment variables.
import { handleAnalyze } from '../server/vision/handler.js';

export async function POST(request: Request): Promise<Response> {
  return handleAnalyze(request, process.env);
}

export async function GET(): Promise<Response> {
  return new Response(JSON.stringify({ ok: false, error: { code: 'bad_request', message: 'Use POST.', retryable: false } }), {
    status: 405,
    headers: { 'content-type': 'application/json' },
  });
}
