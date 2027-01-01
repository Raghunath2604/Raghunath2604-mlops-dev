import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Copy, Cpu, Pause, Play, ShieldCheck, Layers } from 'lucide-react';
import { useCountUp, useInViewOnce, useReducedMotion } from '../lib/useScrollMotion';

const PROOF_STRIP = [
  { icon: ShieldCheck, title: 'Ed25519 Signed OTA', sub: 'SHA-256 & CycloneDX 1.5 SBOM' },
  { icon: Layers, title: 'Apache 2.0 Go Agent', sub: 'v0.8.1 · 19 immutable release assets' },
  { icon: Cpu, title: 'BSP & Driver ABI Gate', sub: 'Blocks bad rollouts pre-download' },
  { icon: CheckCircle2, title: 'ARM64 QEMU Verified', sub: '84 SDK / 117 CI tests · field CSVs pending' },
];

export function HeroSection() {
  const videoRef = useRef(null);
  const bgParallaxRef = useRef(null);
  const hubRef = useRef(null);
  const kpiRef = useRef(null);
  const [paused, setPaused] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [cutawayTilt, setCutawayTilt] = useState({ rx: 0, ry: 0 });
  const installCmd = 'curl -fsSL https://mlopsde.me/install.sh | sh';
  const handleCopyCmd = () => {
    try { navigator.clipboard.writeText(installCmd); } catch {}
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1800);
  };
  const reducedMotion = useReducedMotion();

  const hubInView = useInViewOnce(hubRef);
  const kpiInView = useInViewOnce(kpiRef);

  const daemonMb = useCountUp(4.5, 1, kpiInView, 1000, 0);
  const deltaPct = useCountUp(99.77, 2, kpiInView, 1200, 150);
  const targetCount = useCountUp(6, 0, kpiInView, 900, 300);

  // Sync hero <video> playback cleanly
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused || reducedMotion) {
      v.pause();
    } else {
      v.muted = true;
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }, [paused, reducedMotion]);

  // Subtle GPU-composited scroll parallax inside the hero frame (zero wheel hijacking)
  useEffect(() => {
    if (reducedMotion) return undefined;
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const el = bgParallaxRef.current;
      if (!el) return;
      const y = Math.min(260, Math.max(0, window.scrollY));
      el.style.transform = `translate3d(0, ${(y * 0.22).toFixed(1)}px, 0) scale(${(1.04 + y * 0.00018).toFixed(4)})`;
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const handleCutawayMove = (e) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setCutawayTilt({ rx: -ny * 8, ry: nx * 10 });
  };

  return (
    <>
      {/* 1. Full-bleed distinct cinema background video hero (hero-showroom.mp4, NOT duplicated in #film) */}
      <section
        id="overview"
        data-testid="hero-media-frame"
        className="relative mt-[72px] w-full h-[64svh] min-h-[470px] max-h-[630px] bg-[#0D0F12] overflow-hidden flex items-center justify-center"
      >
        <div
          ref={bgParallaxRef}
          className="absolute inset-0 will-change-transform"
          style={{ transform: 'translate3d(0,0,0) scale(1.04)' }}
        >
          <img
            src="/hero-obsidian-v6.webp"
            srcSet="/hero-obsidian-v6-800.webp 800w, /hero-obsidian-v6.webp 1344w"
            sizes="100vw"
            alt="Matte-black CNC anodized edge AI compute hardware chassis"
            width="1344"
            height="756"
            fetchpriority="high"
            decoding="sync"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          {!reducedMotion && (
            <video
              ref={videoRef}
              src="/videos/hero-showroom.mp4?v=1"
              poster="/hero-obsidian-v6.webp"
              width="1280"
              height="720"
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          )}
        </div>

        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(13,15,18,0.44) 0%, rgba(13,15,18,0.52) 52%, rgba(13,15,18,0.72) 100%)',
          }}
        />

        <div className="relative z-10 max-w-[920px] mx-auto px-6 text-center">
          <h1 className="hero-h font-display font-bold text-[clamp(2.25rem,5vw,3.9rem)] leading-[1.14] tracking-[-0.028em] text-white drop-shadow-[0_2px_28px_rgba(0,0,0,0.45)]">
            Engineered for Edge AI,
            <br />
            Built to Never&nbsp;Brick.
          </h1>
          <p className="mt-4 text-[14.5px] sm:text-[16px] text-white/80 font-medium drop-shadow-[0_1px_12px_rgba(0,0,0,0.5)]">
            Software control plane &amp; Apache 2.0 Go agent — bring your own Jetson, RPi 5, RK3588, or x86 IPC.
          </p>
          <button
            type="button"
            onClick={handleCopyCmd}
            aria-label="Copy quickstart install command"
            className="seg-inline mt-6 inline-flex items-center gap-2.5 bg-[#0D0F12]/80 hover:bg-[#0D0F12] border border-white/25 hover:border-[#FDB913] text-[#FDB913] rounded-full px-4 h-10 font-mono-tech text-[11.5px] sm:text-[12.5px] cursor-pointer transition-colors"
          >
            <span className="truncate">{installCmd}</span>
            {copiedCmd ? <Check size={13} className="shrink-0 text-[#34D399]" /> : <Copy size={13} className="shrink-0 text-white/75" />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Play hero film' : 'Pause hero film'}
          aria-pressed={paused}
          className="seg-inline absolute bottom-5 right-5 z-10 w-9 h-9 rounded-full bg-black/50 border border-white/25 text-white/90 hover:bg-black/75 hover:border-[#FDB913] hover:text-[#FDB913] inline-flex items-center justify-center cursor-pointer transition-colors"
        >
          {paused || reducedMotion ? <Play size={13} /> : <Pause size={13} />}
        </button>
      </section>

      {/* 2. Deep Slate Charcoal Proof Strip (exact Atomberg #232529) */}
      <section className="bg-[#232529] text-[#FFF4F4]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-10 md:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {PROOF_STRIP.map(({ icon: Icon, title, sub }) => (
            <div key={title} className="flex items-start gap-4">
              <div className="shrink-0 mt-0.5 text-[#FDB913]" aria-hidden="true">
                <Icon size={28} strokeWidth={1.6} />
              </div>
              <div>
                <div className="font-display font-bold text-[15px] leading-snug text-[#FFF4F4]">{title}</div>
                <div className="text-[13.5px] text-[#FFF4F4]/60 mt-1 leading-snug">{sub}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Pure White Studio Innovation Hub + 3D-Interactive Cutaway + Count-Up #F7A83E KPIs */}
      <section className="bg-white text-[#0D0F12] py-20 md:py-28">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-16 md:space-y-20">
          <div ref={hubRef} className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <h2 className="font-display font-bold text-[clamp(2.15rem,3.6vw,3.15rem)] leading-[1.12] tracking-[-0.028em] text-[#0D0F12]">
                The <span className={`amber-pill amber-pill-anim ${hubInView ? 'is-visible' : ''}`}>control plane</span> for
                physical AI fleets.
              </h2>
              <p className="text-[17px] sm:text-[18.5px] leading-[1.52] text-[#4B505A] max-w-[540px]">
                Ship Ed25519-signed binary deltas, gate driver mismatches before download, and
                recover faulty models locally across NVIDIA Jetson, Raspberry Pi 5 + Hailo-8,
                Rockchip RK3588, OpenVINO, and Apple Silicon.
              </p>
              <div className="flex flex-wrap items-center gap-5 pt-2">
                <a href="/dashboard" className="cta-primary">
                  Deploy First Node
                </a>
                <a href="#hardware-stack" className="arrow-link text-[#0D0F12]">
                  <span>Explore hardware</span>
                  <span className="arrow-line" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div
              className="lg:col-span-6 hw-3d-stage"
              onMouseMove={handleCutawayMove}
              onMouseLeave={() => setCutawayTilt({ rx: 0, ry: 0 })}
            >
              <div
                className="hw-3d-object"
                style={{ transform: `rotateX(${cutawayTilt.rx.toFixed(2)}deg) rotateY(${cutawayTilt.ry.toFixed(2)}deg)` }}
              >
                <img
                  src="/studio/cutaway-module.webp"
                  alt="Cutaway 3D render of an anodized aluminum edge AI compute module revealing silicon accelerator and copper heat-pipe"
                  width="1200"
                  height="675"
                  loading="eager"
                  decoding="async"
                  className="w-full h-auto block object-contain"
                />
              </div>
            </div>
          </div>

          <div ref={kpiRef} className="grid grid-cols-1 sm:grid-cols-3 gap-10 sm:gap-0 pt-2">
            <div className="sm:pr-10">
              <div className="font-display font-bold text-[clamp(2.85rem,4.6vw,4.625rem)] leading-none tracking-[-0.03em] text-[#F7A83E] tabular-nums">
                {daemonMb.toFixed(1)} MB
              </div>
              <div className="font-display text-[17px] font-bold text-[#0D0F12] mt-3">
                static ARM64 Go daemon (.tar.gz)
              </div>
            </div>
            <div className="sm:pl-10 sm:pr-10 sm:border-l sm:border-[#ECE6E4]">
              <div className="font-display font-bold text-[clamp(2.85rem,4.6vw,4.625rem)] leading-none tracking-[-0.03em] text-[#F7A83E] tabular-nums">
                {deltaPct.toFixed(2)}%
              </div>
              <div className="font-display text-[17px] font-bold text-[#0D0F12] mt-3">
                delta saved on host ONNX (7.32% zip&nbsp;.pt)
              </div>
            </div>
            <div className="sm:pl-10 sm:border-l sm:border-[#ECE6E4]">
              <div className="font-display font-bold text-[clamp(2.85rem,4.6vw,4.625rem)] leading-none tracking-[-0.03em] text-[#F7A83E] tabular-nums">
                {targetCount}
              </div>
              <div className="font-display text-[17px] font-bold text-[#0D0F12] mt-3">
                silicon targets from one manifest
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
