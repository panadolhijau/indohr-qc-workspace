import type { Plugin } from 'vite';
import { loadEnv } from 'vite';
import { handleAnalyze, handleStatus } from './vision/handler.js';

/**
 * Mounts the SAME handlers used by the Vercel functions under /api/* in the
 * local Vite dev server, so `npm run dev` works without the Vercel CLI.
 * Secrets are read from .env.local (NON-prefixed variables), never from
 * VITE_* variables, and never reach the browser bundle.
 */
export function qcApiDevPlugin(): Plugin {
  return {
    name: 'qc-api-dev',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      server.middlewares.use(async (req, res, next) => {
        const url = req.url ?? '';
        if (!url.startsWith('/api/')) return next();
        try {
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const body = Buffer.concat(chunks);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const request = new Request(`http://localhost${url}`, {
            method: req.method,
            headers,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
          });
          let response: Response;
          if (url.startsWith('/api/status')) response = handleStatus(env);
          else if (url.startsWith('/api/analyze')) response = await handleAnalyze(request, env);
          else response = new Response('Not found', { status: 404 });
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch {
          res.statusCode = 500;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: { code: 'internal', message: 'Local API error.', retryable: false } }));
        }
      });
    },
  };
}
