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
<div class="min-h-screen flex flex-col bg-white text-[#0F172A]">
  <header id="nav" class="fixed top-0 left-0 right-0 z-50">
    <div class="max-w-[1200px] mx-auto px-5 md:px-8 h-[60px] flex items-center justify-between gap-6">
      <a href="/" class="flex items-center gap-2 shrink-0" aria-label="mlopsde.me Home">
        <svg width="24" height="24" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0" aria-hidden="true">
          <rect width="36" height="36" rx="7" fill="#0F172A" />
          <path d="M9 25V11.5C9 10.6 10.08 10.14 10.72 10.78L18 18L25.28 10.78C25.92 10.14 27 10.6 27 11.5V25" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M13 25L18 20L23 25" stroke="#60A5FA" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span class="font-semibold text-[15px] tracking-[-0.02em] text-[#0F172A]">mlopsde.me</span>
      </a>
      <nav class="hidden lg:flex items-center gap-6">
        <a href="/compiler" class="text-[13.5px] text-[#475569]">Compiler</a>
        <a href="/workflow" class="text-[13.5px] text-[#475569]">Workflow</a>
        <a href="/benchmarks" class="text-[13.5px] text-[#475569]">Benchmarks</a>
        <a href="/incidents" class="text-[13.5px] text-[#475569]">Incidents</a>
        <a href="/pricing" class="text-[13.5px] text-[#475569]">Pricing</a>
        <a href="/docs" class="text-[13.5px] text-[#475569]">Docs</a>
      </nav>
      <div class="hidden lg:flex items-center gap-3">
        <a href="/login" class="text-[13.5px] text-[#475569] px-2 py-1">Sign in</a>
        <a href="/dashboard" class="inline-flex items-center rounded-[6px] bg-[#0F172A] text-white text-[13px] font-medium h-8 px-3.5">Console</a>
      </div>
    </div>
  </header>
  <div class="flex-1">
    <main>
      <section id="overview" class="bg-white pt-24 md:pt-28 pb-14 md:pb-20 border-b border-[#E2E8F0]">
        <div class="max-w-[1200px] mx-auto px-5 md:px-8">
          <div class="grid grid-cols-1 lg:grid-cols-12 items-start gap-10 lg:gap-12">
            <div class="lg:col-span-6 space-y-5 min-w-0 lg:pt-2">
              <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases" class="inline-flex items-center gap-2 text-[13px] font-medium text-[#1D4ED8]">mlopsd v0.8.0 is out — Apache 2.0 Go agent</a>
              <h1 class="hero-h font-semibold text-[clamp(2rem,3.6vw,3.05rem)] leading-[1.09] tracking-[-0.03em] text-[#0F172A]">
                <span class="block">Model deployments</span>
                <span class="block">that survive bad networks</span>
                <span class="block">and hot edge boards.</span>
              </h1>
              <p class="text-[16px] text-[#475569] max-w-[490px] leading-[1.6]">
                One static Go daemon (~4.3–4.7 MB .tgz) for Jetson, Hailo-8, Rockchip RK3588, OpenVINO, CoreML, and GGUF models. Ships signed <code class="font-mono-tech text-[13px] bg-[#F1F5F9] text-[#0F172A] px-1.5 py-0.5 rounded-[4px]">bsdiff4</code> deltas and rolls back locally in 294ms when RAM or thermals spike.
              </p>
              <div class="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                <a href="/login" class="cta-primary">Start free (10 nodes)</a>
                <a href="/docs" class="cta-secondary">Read the docs</a>
              </div>
              <div class="pt-2 space-y-2 w-full max-w-[500px] min-w-0">
                <div class="flex items-center justify-between gap-1.5 sm:gap-2 bg-[#F8F9FA] rounded-[6px] pl-2.5 sm:pl-3 pr-1 sm:pr-1.5 h-10 border border-[#CBD5E1] min-w-0">
                  <code class="font-mono-tech text-[10px] sm:text-[12px] tracking-[-0.02em] sm:tracking-normal text-[#0F172A] truncate">curl -fsSL https://mlopsde.me/install.sh | sh</code>
                </div>
                <div class="h-4" aria-hidden="true"></div>
              </div>
            </div>
            <div class="lg:col-span-6 space-y-3 min-w-0" data-testid="hero-terminal">
              <div class="rounded-[10px] border border-[#1E293B] bg-[#0F172A] overflow-hidden shadow-[0_12px_32px_-16px_rgba(15,23,42,0.3)] h-[252px]" aria-hidden="true"></div>
              <div class="rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] h-[186px]" aria-hidden="true"></div>
            </div>
          </div>
          <div class="mt-14 pt-6 border-t border-[#E2E8F0] grid grid-cols-2 lg:grid-cols-4 gap-6 text-[13.5px]">
            <div><div class="font-semibold text-[#0F172A]">97.1% smaller deltas</div><div class="text-[#64748B] mt-0.5">bsdiff4 binary patches &amp; LoRA swaps</div></div>
            <div><div class="font-semibold text-[#0F172A]">294ms local rollback</div><div class="text-[#64748B] mt-0.5">Measured median on Jetson Orin</div></div>
            <div><div class="font-semibold text-[#0F172A]">6 hardware targets</div><div class="text-[#64748B] mt-0.5">CUDA, Hailo, RKNN, OpenVINO, CoreML, GGUF</div></div>
            <div><div class="font-semibold text-[#0F172A]">Apache 2.0 edge agent</div><div class="text-[#64748B] mt-0.5">Ed25519 signed · CycloneDX 1.5 SBOM</div></div>
          </div>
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
    rawHtml = rawHtml.replace('<link rel="stylesheet" href="/fonts/fonts.css" />', '');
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
