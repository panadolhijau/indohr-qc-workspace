// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(__dirname, '../..');
let files: { name: string; text: string }[] = [];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

beforeAll(() => {
  const out = mkdtempSync(join(tmpdir(), 'qc-bundle-'));
  // Build with secret-looking values present in the environment, INCLUDING a mistaken VITE_-prefixed-free setup.
  execFileSync(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', out, '--emptyOutDir'], {
    cwd: root,
    env: {
      ...process.env,
      ANTHROPIC_API_KEY: 'sk-ant-CANARY-SECRET-9f8e7d',
      GEMINI_API_KEY: 'AIza-CANARY-GEMINI-SECRET-123456',
      QC_ACCESS_TOKEN: 'CANARY-TOKEN-abc123',
    },
    stdio: 'pipe',
  });
  files = walk(out).filter((f) => /\.(js|html|css|map)$/.test(f)).map((f) => ({ name: f, text: readFileSync(f, 'utf8') }));
}, 180_000);

describe('production frontend bundle', () => {
  it('was built and contains application code', () => {
    expect(files.some((f) => f.name.endsWith('.js') && f.text.length > 100_000)).toBe(true);
  });
  it('does not contain API keys, access tokens, or even the names of the secret variables', () => {
    for (const f of files) {
      for (const needle of ['sk-ant-CANARY', 'AIza-CANARY', 'CANARY-TOKEN', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'QC_ACCESS_TOKEN']) {
        expect(f.text.includes(needle), `${needle} found in ${f.name}`).toBe(false);
      }
    }
  });
  it('does not call the AI provider directly from the browser', () => {
    for (const f of files) {
      expect(f.text.includes('api.anthropic.com'), f.name).toBe(false);
      expect(f.text.includes('generativelanguage.googleapis.com'), f.name).toBe(false);
      expect(f.text.includes('x-api-key'), f.name).toBe(false);
      expect(f.text.includes('x-goog-api-key'), f.name).toBe(false);
    }
  });
  it('talks to its own backend only (/api/analyze, /api/status)', () => {
    const js = files.filter((f) => f.name.endsWith('.js')).map((f) => f.text).join('\n');
    expect(js).toContain('/api/analyze');
    expect(js).toContain('/api/status');
  });
  it('does not read secrets through VITE_ variables', () => {
    const src = readFileSync(join(root, 'src/lib/ai/client.ts'), 'utf8') + readFileSync(join(root, 'src/features/ai/useAi.ts'), 'utf8');
    expect(src).not.toMatch(/import\.meta\.env\.VITE_[A-Z_]*(KEY|TOKEN|SECRET)/);
  });
});
