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
<div class="min-h-screen flex flex-col bg-[#F1EFE8] text-[#0D0F12]">
  <header id="nav" class="fixed top-0 left-0 right-0 z-50 px-3 sm:px-6 pt-3 sm:pt-4 pointer-events-none">
    <div id="nav-capsule" class="max-w-[1360px] mx-auto h-[52px] px-4 sm:px-5 rounded-[4px] flex items-center justify-between gap-6 pointer-events-auto">
      <a href="/" class="flex items-center gap-2.5 shrink-0 text-[#F1EFE8]" aria-label="mlopsde.me Home">
        <svg width="20" height="20" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0" aria-hidden="true">
          <rect width="36" height="36" rx="2" fill="#F1EFE8" />
          <path d="M8.5 26V10.5L18 19L27.5 10.5V26" stroke="#0D0F12" stroke-width="2.8" stroke-linecap="square" stroke-linejoin="miter" />
          <rect x="16" y="23" width="4" height="3" fill="#0D0F12" />
        </svg>
        <span class="font-medium text-[14.5px] tracking-[-0.02em]">mlopsde.me</span>
      </a>
      <nav class="hidden lg:flex items-center gap-7" aria-label="Primary navigation">
        <a href="/#silicon" class="text-[13.5px] text-[#F1EFE8]/72">Silicon</a>
        <a href="/workflow" class="text-[13.5px] text-[#F1EFE8]/72">Architecture</a>
        <a href="/compiler" class="text-[13.5px] text-[#F1EFE8]/72">Compiler</a>
        <a href="/pricing" class="text-[13.5px] text-[#F1EFE8]/72">Pricing</a>
        <a href="/docs" class="text-[13.5px] text-[#F1EFE8]/72">Docs</a>
      </nav>
      <div class="hidden lg:flex items-center gap-4">
        <a href="/login" class="text-[13px] text-[#F1EFE8]/75">Sign in</a>
        <a href="/dashboard" class="inline-flex items-center h-[32px] px-3.5 rounded-[2px] bg-[#F1EFE8] text-[#0D0F12] text-[12.5px] font-medium">Console</a>
      </div>
    </div>
  </header>
  <div class="flex-1">
    <main>
      <section id="overview" data-testid="hero-media-frame" class="relative bg-[#0D0F12] text-[#F1EFE8] min-h-[580px] h-[78svh] max-h-[710px] w-full overflow-hidden flex flex-col justify-end">
        <img src="/hero-obsidian-v6.webp" srcset="/hero-obsidian-v6-800.webp 800w, /hero-obsidian-v6.webp 1344w" sizes="100vw" alt="Matte-black CNC-machined anodized aluminum edge AI compute chassis on dark basalt stone" width="1344" height="756" fetchpriority="high" decoding="sync" class="absolute inset-0 w-full h-full object-cover object-right md:object-center" />
        <div aria-hidden="true" class="absolute inset-0" style="background:linear-gradient(90deg, rgba(10,12,15,0.9) 0%, rgba(10,12,15,0.62) 44%, rgba(10,12,15,0.12) 100%), linear-gradient(180deg, rgba(10,12,15,0.48) 0%, rgba(10,12,15,0.05) 38%, rgba(10,12,15,0.88) 100%)"></div>
        <div class="relative z-10 max-w-[1360px] w-full mx-auto px-5 sm:px-8 md:px-10 pb-12 sm:pb-16 pt-28 flex flex-col md:flex-row md:items-end justify-between gap-10">
          <div class="max-w-[680px] space-y-6">
            <div class="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#F1EFE8]/72">EDGE CONTROL PLANE · V0.8.1 · APACHE 2.0</div>
            <h1 class="hero-h font-normal text-[clamp(2.65rem,5.2vw,4.5rem)] leading-[1.03] tracking-[-0.032em] text-[#F1EFE8]">
              <span class="block">Physical AI runs</span>
              <span class="block">where the cloud</span>
              <span class="block">cannot.</span>
            </h1>
            <div class="flex flex-wrap items-center gap-x-8 gap-y-4 pt-2">
              <a href="/login" class="arrow-link text-[#F1EFE8]"><span>Deploy first node</span><span class="arrow-line" aria-hidden="true"></span></a>
              <a href="#film" class="text-[13.5px] text-[#F1EFE8]/78">Watch product film</a>
            </div>
          </div>
          <a href="#silicon" class="hidden md:inline-flex items-center gap-4 font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#F1EFE8]/70 shrink-0 pb-1" aria-label="Scroll to supported hardware">
            <span>01 / 06</span><span class="w-8 h-px bg-[#F1EFE8]/35" aria-hidden="true"></span><span>Scroll</span>
          </a>
        </div>
      </section>
      <section class="bg-[#F1EFE8] text-[#0D0F12] border-b border-[rgba(13,15,18,0.16)]">
        <div class="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 py-8 md:py-9 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[rgba(13,15,18,0.14)]">
          <div class="lg:pr-8 pb-6 lg:pb-0"><div class="font-normal text-[clamp(2rem,3vw,2.65rem)] leading-none tracking-[-0.03em] text-[#0D0F12] tabular-nums">99.77%</div><p class="font-serif-editorial text-[14.5px] leading-[1.45] text-[#3F434A] mt-3 max-w-[230px]">Host ONNX BSDIFF40 delta saved (105,140 B -> 241 B; 7.32% zip .pt).</p></div>
          <div class="pl-5 lg:pl-8 lg:pr-8 pb-6 lg:pb-0"><div class="font-normal text-[clamp(2rem,3vw,2.65rem)] leading-none tracking-[-0.03em] text-[#0D0F12] tabular-nums">&lt;300ms</div><p class="font-serif-editorial text-[14.5px] leading-[1.45] text-[#3F434A] mt-3 max-w-[230px]">Atomic A/B slot rollback target (physical board CSVs pending).</p></div>
          <div class="lg:pl-8 lg:pr-8 pt-6 lg:pt-0"><div class="font-normal text-[clamp(2rem,3vw,2.65rem)] leading-none tracking-[-0.03em] text-[#0D0F12] tabular-nums">4.5 MB</div><p class="font-serif-editorial text-[14.5px] leading-[1.45] text-[#3F434A] mt-3 max-w-[230px]">Static CGO-free Go daemon compressed archive (.tar.gz, v0.8.1).</p></div>
          <div class="pl-5 lg:pl-8 pt-6 lg:pt-0"><div class="font-normal text-[clamp(2rem,3vw,2.65rem)] leading-none tracking-[-0.03em] text-[#0D0F12] tabular-nums">6</div><p class="font-serif-editorial text-[14.5px] leading-[1.45] text-[#3F434A] mt-3 max-w-[230px]">Heterogeneous silicon targets managed from one manifest.</p></div>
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
