import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const distDir = path.join(frontendDir, 'dist');
const distAssets = path.join(distDir, 'assets');
const targetAssets = path.join(frontendDir, 'assets');

if (!fs.existsSync(distDir)) {
  console.error('[sync-dist] dist directory missing; run vite build first.');
  process.exit(1);
}

if (fs.existsSync(targetAssets)) {
  fs.rmSync(targetAssets, { recursive: true, force: true });
}
fs.mkdirSync(targetAssets, { recursive: true });

if (fs.existsSync(distAssets)) {
  for (const file of fs.readdirSync(distAssets)) {
    fs.copyFileSync(path.join(distAssets, file), path.join(targetAssets, file));
  }
}

const entryHtmlFiles = ['index.html', 'compiler.html', 'pricing.html', 'benchmarks.html', 'incidents.html'];
for (const htmlFile of entryHtmlFiles) {
  const src = path.join(distDir, htmlFile);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(frontendDir, htmlFile));
    console.log(`[sync-dist] Updated frontend/${htmlFile}`);
  }
}
console.log('[sync-dist] React production assets synced cleanly to frontend/.');
