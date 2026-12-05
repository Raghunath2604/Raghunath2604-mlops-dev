import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';

export default defineConfig({
  root: resolve(__dirname, 'web'),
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
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'web/index.html'),
        compiler: resolve(__dirname, 'web/compiler.html'),
        pricing: resolve(__dirname, 'web/pricing.html'),
        benchmarks: resolve(__dirname, 'web/benchmarks.html'),
        incidents: resolve(__dirname, 'web/incidents.html'),
      },
    },
  },
});
