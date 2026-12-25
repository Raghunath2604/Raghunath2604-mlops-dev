import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';

export default defineConfig({
  root: resolve(import.meta.dirname, 'web'),
  base: '/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/v1': 'http://127.0.0.1:8000',
      '/api': 'http://127.0.0.1:8000',
      '/auth': 'http://127.0.0.1:8000',
    },
  },
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'web/index.html'),
        compiler: resolve(import.meta.dirname, 'web/compiler.html'),
        pricing: resolve(import.meta.dirname, 'web/pricing.html'),
        benchmarks: resolve(import.meta.dirname, 'web/benchmarks.html'),
        incidents: resolve(import.meta.dirname, 'web/incidents.html'),
        workflow: resolve(import.meta.dirname, 'web/workflow.html'),
      },
    },
  },
});
