// Vercel Function: GET /api/status  (reports whether AI analysis is available; never returns secrets)
import { handleStatus } from '../server/vision/handler.js';

export async function GET(): Promise<Response> {
  return handleStatus(process.env);
}
