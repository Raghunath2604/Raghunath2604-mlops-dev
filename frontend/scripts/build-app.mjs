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
<div class="min-h-screen flex flex-col bg-white text-[#0D0F12]">
  <header id="nav" class="fixed top-0 left-0 right-0 z-50 h-[72px]">
    <div class="max-w-[1320px] h-full mx-auto px-5 sm:px-8 flex items-center justify-between gap-6">
      <a href="/" class="flex items-center gap-2.5 shrink-0 text-[#0D0F12]" aria-label="mlopsde.me Home">
        <svg width="24" height="24" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect width="36" height="36" rx="4" fill="#0D0F12" />
          <path d="M8.5 26V10.5L18 19L27.5 10.5V26" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="square" stroke-linejoin="miter" />
          <rect x="16" y="23" width="4" height="3" fill="#F5B700" />
        </svg>
        <span class="font-display font-bold text-[18px] tracking-[-0.03em]">mlopsde.me</span>
      </a>
      <nav class="hidden md:flex items-center gap-8" aria-label="Primary navigation">
        <a href="/#solutions" class="text-[14px] font-medium text-[#4B505A]">Solutions</a>
        <a href="/#silicon" class="text-[14px] font-medium text-[#4B505A]">Silicon</a>
        <a href="/pricing" class="text-[14px] font-medium text-[#4B505A]">Pricing</a>
        <a href="/docs" class="text-[14px] font-medium text-[#4B505A]">Docs</a>
      </nav>
      <div class="hidden md:flex items-center gap-4">
        <a href="/login" class="text-[14px] font-medium text-[#4B505A]">Sign in</a>
        <a href="/#get-in-touch" class="cta-amber !h-[42px] !px-6 !text-[14px]">Get in touch</a>
      </div>
    </div>
  </header>
  <div class="flex-1">
    <main>
      <section id="overview" data-testid="hero-media-frame" class="relative mt-[72px] w-full h-[64svh] min-h-[470px] max-h-[630px] bg-[#0D0F12] overflow-hidden flex items-center justify-center">
        <img src="/hero-obsidian-v6.webp" srcset="/hero-obsidian-v6-800.webp 800w, /hero-obsidian-v6.webp 1344w" sizes="100vw" alt="Matte-black CNC anodized edge AI compute hardware chassis" width="1344" height="756" fetchpriority="high" decoding="sync" class="absolute inset-0 w-full h-full object-cover object-center" />
        <div aria-hidden="true" class="absolute inset-0" style="background:linear-gradient(180deg, rgba(13,15,18,0.46) 0%, rgba(13,15,18,0.52) 50%, rgba(13,15,18,0.68) 100%)"></div>
        <div class="relative z-10 max-w-[920px] mx-auto px-6 text-center">
          <h1 class="hero-h font-display font-bold text-[clamp(2.25rem,5vw,3.9rem)] leading-[1.14] tracking-[-0.028em] text-white">Engineered for Edge AI,<br />Built to Never&nbsp;Brick.</h1>
        </div>
      </section>
      <section class="bg-[#232529] text-[#FFF4F4]">
        <div class="max-w-[1320px] mx-auto px-5 sm:px-8 py-10 md:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div><div class="font-bold text-[15px] text-[#FFFDF9]">Ed25519 Signed OTA</div><div class="text-[13px] text-[#B8BEC8] mt-1">SHA-256 &amp; CycloneDX 1.5 SBOM</div></div>
          <div><div class="font-bold text-[15px] text-[#FFFDF9]">Apache 2.0 Go Agent</div><div class="text-[13px] text-[#B8BEC8] mt-1">v0.8.1 · 19 immutable release assets</div></div>
          <div><div class="font-bold text-[15px] text-[#FFFDF9]">BSP &amp; Driver ABI Gate</div><div class="text-[13px] text-[#B8BEC8] mt-1">Blocks bad rollouts pre-download</div></div>
          <div><div class="font-bold text-[15px] text-[#FFFDF9]">ARM64 QEMU Verified</div><div class="text-[13px] text-[#B8BEC8] mt-1">81/81 tests · 8/8 server parity</div></div>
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
