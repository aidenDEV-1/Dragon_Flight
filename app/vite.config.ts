import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // relative asset URLs: the build also works under a sub-path (GitHub Pages: /Dragon_Flight/)
  base: './',
  resolve: {
    // api/src/domain is pure TS shared with the server (scoring formula, API types)
    alias: { '@shared': fileURLToPath(new URL('../api/src/domain', import.meta.url)) },
  },
  server: {
    port: 5180,
    // root dev:swa proxies a fixed http://localhost:5180 (5173 is often taken by other Vite projects)
    strictPort: true,
    // allow serving ../api/src/domain
    fs: { allow: ['..'] },
  },
  build: {
    outDir: 'dist',
    // Phaser alone is ~1.2MB
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
