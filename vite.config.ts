import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, 'src/client');

// Standalone multi-page build: each HTML file is one "record" of the game.
// Pages link to each other with relative URLs (index → archive → routes → evidence → final).
export default defineConfig({
  root,
  base: './',
  publicDir: resolve(import.meta.dirname, 'public'),
  server: { port: 5173, open: true },
  preview: { port: 4173 },
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: {
        index: resolve(root, 'index.html'),
        archive: resolve(root, 'archive.html'),
        routes: resolve(root, 'routes.html'),
        evidence: resolve(root, 'evidence.html'),
        final: resolve(root, 'final.html'),
      },
    },
  },
});
