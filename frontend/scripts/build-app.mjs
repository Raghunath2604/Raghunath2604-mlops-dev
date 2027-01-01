import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import esbuild from 'esbuild';
import { compile, optimize } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const webDir = path.join(frontendDir, 'web');
const assetsDir = path.join(frontendDir, 'assets');

function shortHash(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
}

const LANDING_HERO_SHELL = `
<div class="min-h-screen flex flex-col bg-[#0A0D12] text-[#F2F4F8]">
  <header id="nav" class="fixed top-0 left-0 right-0 z-50 h-[72px] nav-night">
    <div class="max-w-[1320px] h-full mx-auto px-6 sm:px-8 flex items-center justify-between gap-6">
      <a href="/" class="flex items-center gap-2.5 shrink-0 text-[#F2F4F8]" aria-label="mlopsde.me Home">
        <svg width="28" height="28" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect width="100" height="100" rx="22" fill="#0F1015" />
          <g transform="translate(10 10) scale(0.8)">
            <path d="M 14.0 13.75 L 36.25 14.0 L 43.25 15.5 L 51.25 19.0 L 54.25 21.0 L 58.5 24.75 L 62.25 29.5 L 65.25 34.75 L 58.25 38.0 L 32.75 49.5 L 41.0 40.75 Z" fill="#FD562A" />
            <path d="M 74.25 37.25 L 79.0 37.5 L 82.5 39.0 L 83.75 40.0 L 91.0 41.0 L 92.25 41.25 L 92.0 41.5 L 81.5 46.0 L 79.5 49.0 L 76.5 52.25 L 70.75 56.5 L 66.25 58.75 L 60.5 60.75 L 52.75 62.5 L 48.0 63.0 L 47.0 63.5 L 12.75 86.25 L 16.75 80.5 L 29.0 63.25 L 8.0 55.5 L 31.75 55.5 L 64.75 40.25 L 70.5 38.0 Z" fill="#FD562A" />
          </g>
        </svg>
        <span class="font-display font-bold text-[18px] tracking-[-0.03em]">mlopsde.me</span>
      </a>
      <nav class="hidden md:flex items-center gap-8" aria-label="Primary navigation">
        <a href="/#solutions" class="text-[14px] font-medium text-white/75">Solutions</a>
        <a href="/#silicon" class="text-[14px] font-medium text-white/75">Silicon</a>
        <a href="/pricing" class="text-[14px] font-medium text-white/75">Pricing</a>
        <a href="/docs" class="text-[14px] font-medium text-white/75">Docs</a>
      </nav>
      <div class="hidden md:flex items-center gap-4">
        <a href="/login" class="text-[14px] font-medium text-white/80">Sign in</a>
        <a href="/#get-in-touch" class="cta-brand !h-[40px] !px-5 !text-[14px]">Get in touch</a>
      </div>
    </div>
  </header>
  <div class="flex-1">
    <main>
      <section id="overview" data-testid="hero-media-frame" class="relative mt-[72px] w-full bg-[#0A0D12] text-[#F2F4F8] overflow-hidden border-b border-white/[0.06]">
        <div class="relative z-10 max-w-[1320px] mx-auto px-6 sm:px-8 py-12 md:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div class="lg:col-span-6 space-y-6">
            <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/15 bg-white/[0.04] font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#CBD5E1]">
              <span class="w-2 h-2 rounded-full bg-[#FD562A]" aria-hidden="true"></span>
              <span>Apache 2.0 · v0.8.1 · Offline-First</span>
            </div>
            <h1 class="hero-h font-display font-bold text-[clamp(2.5rem,5vw,4.35rem)] leading-[1.06] tracking-[-0.035em] text-[#F2F4F8]">Engineered for Edge AI. <span class="text-[#FD562A]">Built for Real&nbsp;Fleets.</span></h1>
            <p class="text-[16px] sm:text-[17px] leading-[1.65] text-[#B4BECC] max-w-[56ch]">Software-only control plane and static Go daemon. Ship Ed25519-signed binary deltas, block incompatible driver ABIs pre-download, and roll back locally on Jetson, RPi 5, RK3588, or x86 IPCs.</p>
          </div>
        </div>
      </section>
      <section id="dawn-band" class="bg-[#0A0D12] text-[#F2F4F8]">
        <div class="max-w-[1320px] mx-auto px-6 sm:px-8 py-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div class="p-6 rounded-[16px] border border-white/10"><div class="font-bold text-[15px] text-[#F2F4F8]">Ed25519 Signed OTA</div><div class="text-[13.5px] text-[#B4BECC] mt-1">SHA-256 &amp; CycloneDX 1.5 SBOM</div></div>
          <div class="p-6 rounded-[16px] border border-white/10"><div class="font-bold text-[15px] text-[#F2F4F8]">Apache 2.0 Go Agent</div><div class="text-[13.5px] text-[#B4BECC] mt-1">v0.8.1 · 19 immutable release assets</div></div>
          <div class="p-6 rounded-[16px] border border-white/10"><div class="font-bold text-[15px] text-[#F2F4F8]">BSP &amp; Driver ABI Gate</div><div class="text-[13.5px] text-[#B4BECC] mt-1">Blocks bad rollouts pre-download</div></div>
          <div class="p-6 rounded-[16px] border border-white/10"><div class="font-bold text-[15px] text-[#F2F4F8]">ARM64 Verified in CI</div><div class="text-[13.5px] text-[#B4BECC] mt-1">84 SDK / 131 pytest · field CSVs pending</div></div>
        </div>
      </section>
    </main>
  </div>
</div>
`.trim();

async function main() {
  const t0 = Date.now();
  if (fs.existsSync(assetsDir)) {
    fs.rmSync(assetsDir, { recursive: true, force: true });
  }
  fs.mkdirSync(assetsDir, { recursive: true });

  // 1. Scan & compile Tailwind v4 + custom Atelier CSS
  const cssInputPath = path.join(webDir, 'src', 'styles', 'atelier.css');
  const cssSource = fs.readFileSync(cssInputPath, 'utf8');
  const scanner = new Scanner({
    sources: [{ base: webDir, pattern: '**/*.{html,js,jsx,ts}', negated: false }],
  });
  const candidates = scanner.scan();

  const compiler = await compile(cssSource, {
    base: path.dirname(cssInputPath),
    onDependency() {},
  });
  const compiledCss = compiler.build(candidates);
  const optimizedCss = optimize(compiledCss, { minify: true }).code;
  const cssHash = shortHash(optimizedCss);
  const cssFileName = `atelier-${cssHash}.css`;
  fs.writeFileSync(path.join(assetsDir, cssFileName), optimizedCss, 'utf8');

  // 2. Bundle React + Lucide cleanly with esbuild (splitting secondary sections)
  const usedLucideIcons = new Set();
  const collectLucide = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) collectLucide(p);
      else if (/\.(js|jsx|ts|tsx)$/.test(ent.name)) {
        const src = fs.readFileSync(p, 'utf8');
        for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]lucide-react['"]/g)) {
          for (const part of m[1].split(',')) {
            const sym = part.trim().split(/\s+as\s+/)[0].trim();
            if (sym) usedLucideIcons.add(sym);
          }
        }
      }
    }
  };
  collectLucide(path.join(webDir, 'src'));

  const ignoreCssInJsPlugin = {
    name: 'ignore-css-imports',
    setup(build) {
      build.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' }));
      if (usedLucideIcons.size > 0 && !usedLucideIcons.has('icons')) {
        build.onLoad({ filter: /lucide-react[\\/]dist[\\/]esm[\\/]lucide-react\.js$/ }, (args) => {
          const raw = fs.readFileSync(args.path, 'utf8');
          const filtered = raw
            .split(/\r?\n/)
            .filter((line) => {
              if (line.includes('./createLucideIcon.js') || line.includes('./Icon.js')) return true;
              if (!line.startsWith('export {')) return false;
              const matches = line.match(/\bas\s+([A-Za-z0-9_]+)/g) || [];
              return matches.some((m) => usedLucideIcons.has(m.slice(3).trim()));
            })
            .join('\n');
          return { contents: filtered, loader: 'js', resolveDir: path.dirname(args.path) };
        });
      }
    },
  };

  const result = await esbuild.build({
    entryPoints: [path.join(webDir, 'src', 'main.jsx')],
    bundle: true,
    splitting: true,
    minify: true,
    sourcemap: false,
    format: 'esm',
    outdir: assetsDir,
    entryNames: 'app-[hash]',
    chunkNames: 'chunk-[hash]',
    target: ['es2020', 'chrome96', 'safari15'],
    jsx: 'automatic',
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    plugins: [ignoreCssInJsPlugin],
    write: true,
    metafile: true,
  });

  const outputs = Object.entries(result.metafile.outputs || {});
  const entryOut =
    outputs.find(([outPath]) => path.basename(outPath).startsWith('app-')) ||
    outputs.find(([, meta]) => meta.entryPoint);
  const jsFileName = entryOut ? path.basename(entryOut[0]) : 'app.js';
  const jsBytes = entryOut ? entryOut[1].bytes : 0;

  const fontsCssPath = path.join(frontendDir, 'fonts', 'fonts.css');
  const fontsCssInline = fs.existsSync(fontsCssPath)
    ? `<style>${fs.readFileSync(fontsCssPath, 'utf8').replace(/\s+/g, ' ').trim()}</style>`
    : '<link rel="stylesheet" href="/fonts/fonts.css" />';

  // 2b. Emit browser global single source of truth (frontend/product-config.js) from productConfig.ts
  await esbuild.build({
    entryPoints: [path.join(webDir, 'src', 'lib', 'productConfig.ts')],
    bundle: true,
    minify: true,
    format: 'iife',
    globalName: 'MLOPS_CONFIG_MODULE',
    footer: {
      js: 'window.MLOPS_PRODUCT_CONFIG = (window.MLOPS_CONFIG_MODULE && window.MLOPS_CONFIG_MODULE.PRODUCT_CONFIG) || window.MLOPS_CONFIG_MODULE;',
    },
    outfile: path.join(frontendDir, 'product-config.js'),
    target: ['es2020', 'chrome96', 'safari15'],
  });

  // 3. Emit entry HTML pages cleanly into frontend/
  const entryHtmlFiles = ['index.html', 'compiler.html', 'pricing.html', 'benchmarks.html', 'incidents.html', 'workflow.html'];
  for (const htmlFile of entryHtmlFiles) {
    let rawHtml = fs.readFileSync(path.join(webDir, htmlFile), 'utf8');
    rawHtml = rawHtml.replace(/<link rel="stylesheet" href="\/fonts\/fonts\.css(?:\?v=\d+)?"\s*\/>/, '');
    const cssTag = htmlFile === 'index.html'
      ? `<style>${optimizedCss}</style>`
      : `<link rel="stylesheet" href="/assets/${cssFileName}" />`;
    const styleTags = `${fontsCssInline}\n${cssTag}`;
    rawHtml = rawHtml.replace('</head>', `${styleTags}\n</head>`);
    let builtHtml = rawHtml.replace(
      '<script type="module" src="/src/main.jsx"></script>',
      `<script type="module" src="/assets/${jsFileName}"></script>`
    );
    if (htmlFile === 'index.html') {
      builtHtml = builtHtml.replace(
        '<div id="root" data-page="landing"></div>',
        `<div id="root" data-page="landing">${LANDING_HERO_SHELL}</div>`
      );
    }
    fs.writeFileSync(path.join(frontendDir, htmlFile), builtHtml, 'utf8');
  }

  console.log(
    `[build-app] Built ${cssFileName} (${(optimizedCss.length / 1024).toFixed(1)} KB) & ${jsFileName} (${(
      jsBytes / 1024
    ).toFixed(1)} KB, ${outputs.length} chunks) across ${entryHtmlFiles.length} entry pages in ${Date.now() - t0}ms.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
