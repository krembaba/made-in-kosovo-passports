import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const repoRoot = '../..';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, '');
  return {
    plugins: [react()],
    // One .env at the repo root; only VITE_* reach the browser.
    envDir: repoRoot,
    server: {
      port: 5173,
      strictPort: true,
      // The browser (and the phone in the demo) only needs to reach Vite; /api is forwarded to Fastify.
      proxy: { '/api': `http://localhost:${env.API_PORT || 3000}` },
    },
  };
});
