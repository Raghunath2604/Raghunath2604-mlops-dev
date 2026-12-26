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
<div class="min-h-screen flex flex-col bg-[#EAE8E3] text-[#111214] relative">
  <header id="nav" class="fixed top-0 left-0 right-0 z-50">
    <div class="max-w-[1320px] mx-auto px-5 md:px-10 h-[60px] flex items-center justify-between gap-6">
      <a href="/" class="flex items-center gap-2.5 shrink-0" aria-label="mlopsde.me Home">
        <svg width="24" height="24" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0" aria-hidden="true">
          <rect width="36" height="36" rx="8.5" fill="#111214" />
          <circle cx="30" cy="6" r="1.75" fill="#FF5A1F" />
          <path d="M8.5 26V11.2C8.5 10.26 9.64 9.79 10.31 10.45L18 18.05L25.69 10.45C26.36 9.79 27.5 10.26 27.5 11.2V26" stroke="#F5F4F0" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M12.5 26L18 20.5L23.5 26" stroke="#FF5A1F" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="18" cy="18.05" r="2.2" fill="#FF5A1F" />
        </svg>
        <span class="font-display font-semibold text-[15.5px] tracking-[-0.02em] text-[#111214]">mlopsde.me</span>
      </a>
      <nav class="hidden lg:flex items-center gap-7">
        <a href="/workflow" class="text-[13.5px] font-normal text-[#4D515A]">Flow</a>
        <a href="/compiler" class="text-[13.5px] font-normal text-[#4D515A]">Compiler</a>
        <a href="/benchmarks" class="text-[13.5px] font-normal text-[#4D515A]">Benchmarks</a>
        <a href="/incidents" class="text-[13.5px] font-normal text-[#4D515A]">Incidents</a>
        <a href="/pricing" class="text-[13.5px] font-normal text-[#4D515A]">Pricing</a>
        <a href="/docs" class="text-[13.5px] font-normal text-[#4D515A]">Docs</a>
      </nav>
      <div class="hidden lg:flex items-center gap-3">
        <a href="/login" class="text-[13.5px] font-normal text-[#4D515A] px-2 py-1.5">Sign in</a>
        <a href="/dashboard" class="inline-flex items-center gap-1.5 rounded-[6px] bg-[#111214] text-white text-[13px] font-medium h-9 px-3.5">Console</a>
      </div>
    </div>
    <div class="h-px w-full bg-[#C2410C]/65 scrollite-rule" aria-hidden="true"></div>
  </header>
  <div class="flex-1 relative z-10">
    <main class="relative">
      <section id="overview" class="band-stone relative pt-24 md:pt-28 lg:pt-32 pb-12 md:pb-16 overflow-hidden border-b border-[rgba(17,18,20,0.09)]">
        <div class="max-w-[1320px] w-full mx-auto px-5 md:px-10">
          <div class="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-14">
            <div class="lg:col-span-6 space-y-6 min-w-0">
              <a href="/workflow" class="inline-flex items-center gap-2 font-mono-tech text-[11.5px] font-medium text-[#4D515A]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#C2410C]" aria-hidden="true"></span>
                <span>v0.8.0 · Apache 2.0 Edge AI Control Plane</span>
              </a>
              <h1 class="hero-h font-display font-medium text-[clamp(2.5rem,4.7vw,4.15rem)] leading-[1.01] tracking-[-0.036em] text-[#111214]">
                <span class="block">Compile once.</span>
                <span class="block">Never <span class="text-[#C2410C]">brick</span></span>
                <span class="block">the edge.</span>
              </h1>
              <p class="text-[16.5px] md:text-[17.5px] text-[#4D515A] max-w-[490px] leading-[1.55] font-normal">
                Ship models across NVIDIA Jetson, Hailo-8, RK3588, OpenVINO, CoreML, and quantized <span class="text-[#111214] font-medium">GGUF + LoRA</span> runtimes with 97.1% smaller deltas and atomic local rollback.
              </p>
              <div class="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                <a href="/pricing" class="cta-primary !px-3.5 sm:!px-[18px]"><span>Deploy first node</span></a>
                <a href="/#hardware" class="cta-ash !px-3.5 sm:!px-4">Inspect real boards</a>
              </div>
              <div class="pt-2 space-y-2 w-full max-w-[500px] min-w-0">
                <div class="flex items-center justify-between gap-1.5 sm:gap-2 bg-white rounded-[6px] pl-2.5 sm:pl-3.5 pr-1 sm:pr-1.5 h-11 border border-[rgba(17,18,20,0.09)] shadow-[0_1px_2px_rgba(17,18,20,0.04)] min-w-0">
                  <code class="font-mono-tech text-[10px] sm:text-[12px] tracking-[-0.015em] sm:tracking-normal text-[#111214] truncate">curl -fsSL https://mlopsde.me/install.sh | sh</code>
                </div>
                <div class="h-4" aria-hidden="true"></div>
              </div>
            </div>
            <div class="lg:col-span-6 relative">
              <div class="relative z-10 rounded-[10px] overflow-hidden border border-[rgba(17,18,20,0.12)] bg-[#090B0E] shadow-[0_14px_40px_-22px_rgba(17,18,20,0.28)]">
                <div class="relative aspect-[16/11] bg-[#090B0E] overflow-hidden">
                  <img src="/hero-hardware.webp" srcset="/hero-hardware-640.webp 640w, /hero-hardware-800.webp 800w, /hero-hardware.webp 1280w" sizes="(max-width: 1023px) calc(100vw - 40px), 620px" alt="Real-world hardware workflow film demonstrating multi-silicon compilation, bsdiff4 delta OTA, and 294ms rollback" width="1280" height="880" fetchpriority="high" decoding="sync" class="w-full h-full object-cover block" />
                </div>
              </div>
              <div class="mt-3 h-6" aria-hidden="true"></div>
            </div>
          </div>
          <div class="mt-14 md:mt-16 pt-8 border-t border-[rgba(17,18,20,0.09)] grid grid-cols-2 lg:grid-cols-4 gap-y-6 gap-x-8">
            <div class="space-y-1"><div class="font-display font-medium text-[clamp(1.65rem,2.4vw,2.15rem)] leading-none tracking-[-0.03em] text-[#111214] tabular-nums">97.1%</div><div class="text-[13px] text-[#4D515A] leading-snug">smaller bsdiff4 binary deltas</div></div>
            <div class="space-y-1"><div class="font-display font-medium text-[clamp(1.65rem,2.4vw,2.15rem)] leading-none tracking-[-0.03em] text-[#111214] tabular-nums">294ms</div><div class="text-[13px] text-[#4D515A] leading-snug">median Jetson Orin local rollback</div></div>
            <div class="space-y-1"><div class="font-display font-medium text-[clamp(1.65rem,2.4vw,2.15rem)] leading-none tracking-[-0.03em] text-[#111214] tabular-nums">6 targets</div><div class="text-[13px] text-[#4D515A] leading-snug">CUDA, Hailo, RKNN, OpenVINO, CoreML, GGUF</div></div>
            <div class="space-y-1"><div class="font-display font-medium text-[clamp(1.65rem,2.4vw,2.15rem)] leading-none tracking-[-0.03em] text-[#111214] tabular-nums">Apache 2.0</div><div class="text-[13px] text-[#4D515A] leading-snug">Ed25519 signed · CycloneDX SBOM</div></div>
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
