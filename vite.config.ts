import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { qcApiDevPlugin } from './server/devPlugin.js';

export default defineConfig({
  plugins: [react(), qcApiDevPlugin()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/tests/setup.ts'],
    testTimeout: 60_000,
  },
});
