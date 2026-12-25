"""Render crisp high-DPI PNG, WebP, JPG, and animated GIF architecture visuals
from the canonical SVGs in docs/assets/ using headless Chromium + Pillow.
"""
import io
import pathlib
import shutil
import subprocess
from PIL import Image

REPO = pathlib.Path(__file__).resolve().parent.parent
DOCS_ASSETS = REPO / "docs" / "assets"
FRONTEND = REPO / "frontend"

def find_chromium() -> str:
    ms_pw = pathlib.Path.home() / "AppData" / "Local" / "ms-playwright"
    if ms_pw.exists():
        shells = sorted(ms_pw.rglob("chrome-headless-shell.exe"), reverse=True)
        if shells:
            return str(shells[0])
    chrome = pathlib.Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    if chrome.exists():
        return str(chrome)
    raise RuntimeError("No Chromium executable found for SVG rendering.")

NODE_SCRIPT = r"""
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

(async () => {
  const exe = process.argv[1];
  const svgPath = process.argv[2];
  const outDir = process.argv[3];
  const w = Number(process.argv[4]);
  const h = Number(process.argv[5]);
  const frames = Number(process.argv[6] || 1);
  const svgText = fs.readFileSync(svgPath, 'utf8');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    @font-face { font-family: 'Space Grotesk'; font-weight: 500 700; src: url('file:///${path.resolve("frontend/fonts/space-grotesk-latin.woff2").replace(/\\/g,"/")}') format('woff2'); }
    @font-face { font-family: 'Inter'; font-weight: 400 700; src: url('file:///${path.resolve("frontend/fonts/inter-latin.woff2").replace(/\\/g,"/")}') format('woff2'); }
    @font-face { font-family: 'JetBrains Mono'; font-weight: 400 600; src: url('file:///${path.resolve("frontend/fonts/jetbrains-mono-latin.woff2").replace(/\\/g,"/")}') format('woff2'); }
    html, body { margin: 0; padding: 0; overflow: hidden; background: #EAE8E3; width: ${w}px; height: ${h}px; }
    svg { display: block; width: ${w}px; height: ${h}px; }
  </style></head><body>${svgText}</body></html>`;

  const browser = await chromium.launch({ executablePath: exe });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: frames > 1 ? 1 : 2 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);

  if (frames === 1) {
    await page.screenshot({ path: path.join(outDir, 'static.png'), type: 'png' });
  } else {
    const svg = await page.$('svg');
    for (let i = 0; i < frames; i++) {
      const t = (i * 0.14).toFixed(2);
      await page.evaluate((sec) => {
        const s = document.querySelector('svg');
        if (s && s.setCurrentTime) {
          s.pauseAnimations && s.pauseAnimations();
          s.setCurrentTime(Number(sec));
        }
        document.getAnimations().forEach((a) => {
          a.pause();
          a.currentTime = Number(sec) * 1000;
        });
      }, t);
      await page.screenshot({ path: path.join(outDir, `frame_${String(i).padStart(2, '0')}.png`), type: 'png' });
    }
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
"""

def render_svg(exe: str, svg_path: pathlib.Path, w: int, h: int, frames: int = 1):
    tmp = REPO / "scratch" / f"svg_render_{svg_path.stem}_{frames}"
    if tmp.exists():
        shutil.rmtree(tmp)
    tmp.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["node", "-e", NODE_SCRIPT, exe, str(svg_path), str(tmp), str(w), str(h), str(frames)],
        cwd=str(REPO),
        check=True,
    )
    return tmp

def main():
    exe = find_chromium()
    print("Using Chromium:", exe)

    # 1. Static retina architecture PNG + WebP + replace fig1 JPG
    arch_svg = DOCS_ASSETS / "architecture-dynamic.svg"
    t1 = render_svg(exe, arch_svg, 1280, 740, frames=1)
    im1 = Image.open(t1 / "static.png").convert("RGB")
    im1.save(DOCS_ASSETS / "architecture.png", optimize=True)
    im1.resize((1280, 740), Image.Resampling.LANCZOS).save(DOCS_ASSETS / "fig1_edge_mlops_architecture.jpg", quality=92, optimize=True)
    im1.resize((1600, 925), Image.Resampling.LANCZOS).save(FRONTEND / "architecture.webp", format="WEBP", quality=86, method=6)
    print(f"Saved architecture.png ({(DOCS_ASSETS/'architecture.png').stat().st_size//1024}KB), frontend/architecture.webp ({(FRONTEND/'architecture.webp').stat().st_size//1024}KB)")

    # 2. Animated GIF ("dynamic PNG") of architecture flow (18 frames)
    tg = render_svg(exe, arch_svg, 1280, 740, frames=18)
    gframes = [Image.open(p).convert("P", palette=Image.Palette.ADAPTIVE, colors=128) for p in sorted(tg.glob("frame_*.png"))]
    gframes[0].save(
        DOCS_ASSETS / "architecture-flow.gif",
        save_all=True,
        append_images=gframes[1:],
        duration=120,
        loop=0,
        optimize=True,
    )
    print(f"Saved architecture-flow.gif ({(DOCS_ASSETS/'architecture-flow.gif').stat().st_size//1024}KB, {len(gframes)} frames)")

    # 3. Static retina canary workflow PNG + replace fig2 JPG
    wf_svg = DOCS_ASSETS / "canary-workflow-dynamic.svg"
    t2 = render_svg(exe, wf_svg, 1280, 540, frames=1)
    im2 = Image.open(t2 / "static.png").convert("RGB")
    im2.save(DOCS_ASSETS / "canary-workflow.png", optimize=True)
    im2.resize((1280, 540), Image.Resampling.LANCZOS).save(DOCS_ASSETS / "fig2_canary_circuit_breaker_workflow.jpg", quality=92, optimize=True)
    im2.resize((1600, 675), Image.Resampling.LANCZOS).save(FRONTEND / "canary-workflow.webp", format="WEBP", quality=86, method=6)
    print(f"Saved canary-workflow.png ({(DOCS_ASSETS/'canary-workflow.png').stat().st_size//1024}KB), frontend/canary-workflow.webp ({(FRONTEND/'canary-workflow.webp').stat().st_size//1024}KB)")

    # Mirror dynamic SVGs to frontend/ so web pages serve them natively too
    shutil.copy2(arch_svg, FRONTEND / "architecture-dynamic.svg")
    shutil.copy2(wf_svg, FRONTEND / "canary-workflow-dynamic.svg")

    # Cleanup scratch
    for d in (t1, tg, t2):
        shutil.rmtree(d, ignore_errors=True)

if __name__ == "__main__":
    main()
