import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Cpu, Pause, Play, ShieldCheck, Layers } from 'lucide-react';

const AWARDS_STRIP = [
  {
    icon: ShieldCheck,
    title: 'Ed25519 Signed OTA',
    sub: 'SHA-256 & CycloneDX 1.5 SBOM',
  },
  {
    icon: Layers,
    title: 'Apache 2.0 Go Agent',
    sub: 'v0.8.1 · 19 immutable release assets',
  },
  {
    icon: Cpu,
    title: 'BSP & Driver ABI Gate',
    sub: 'Blocks bad rollouts pre-download',
  },
  {
    icon: CheckCircle2,
    title: 'ARM64 QEMU Verified',
    sub: '81/81 tests · 8/8 server parity',
  },
];

export function HeroSection() {
  const videoRef = useRef(null);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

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

  return (
    <>
      {/* 1. Full-bleed live looping video hero (Atomberg centered confidence) */}
      <section
        id="overview"
        data-testid="hero-media-frame"
        className="relative mt-[72px] w-full h-[64svh] min-h-[470px] max-h-[630px] bg-[#0D0F12] overflow-hidden flex items-center justify-center"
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
            src="/videos/ch1-compile.mp4?v=2"
            poster="/hero-obsidian-v6.webp"
            width="1280"
            height="540"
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
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(13,15,18,0.46) 0%, rgba(13,15,18,0.52) 50%, rgba(13,15,18,0.68) 100%)',
          }}
        />

        <div className="relative z-10 max-w-[920px] mx-auto px-6 text-center">
          <h1 className="hero-h font-bold text-[clamp(2.2rem,5vw,3.9rem)] leading-[1.12] tracking-[-0.025em] text-white drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
            Engineered for Edge AI,
            <br />
            Built to Never&nbsp;Brick.
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Play hero film' : 'Pause hero film'}
          aria-pressed={paused}
          className="seg-inline absolute bottom-5 right-5 z-10 w-9 h-9 rounded-full bg-black/45 border border-white/25 text-white/90 hover:bg-black/70 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
        >
          {paused || reducedMotion ? <Play size={13} /> : <Pause size={13} />}
        </button>
      </section>

      {/* 2. Deep Slate Charcoal Proof Strip (lands cleanly inside initial 1440×900 fold) */}
      <section className="bg-[#1F2227] text-white">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-10 md:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {AWARDS_STRIP.map(({ icon: Icon, title, sub }) => (
            <div key={title} className="flex items-start gap-4">
              <div className="shrink-0 mt-0.5 text-[#F5B700]" aria-hidden="true">
                <Icon size={28} strokeWidth={1.6} />
              </div>
              <div>
                <div className="font-bold text-[15px] leading-snug text-[#FFFDF9]">{title}</div>
                <div className="text-[13px] text-[#B8BEC8] mt-1 leading-snug">{sub}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Pure White Studio Innovation Hub + Floating 3D Cutaway + Oversized Amber KPIs */}
      <section className="bg-white text-[#0D0F12] py-20 md:py-28">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-16 md:space-y-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <h2 className="font-bold text-[clamp(2.2rem,3.6vw,3.15rem)] leading-[1.12] tracking-[-0.028em] text-[#0D0F12]">
                The <span className="amber-pill">control plane</span> for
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
                <a href="/workflow" className="arrow-link text-[#0D0F12]">
                  <span>Inspect live flow</span>
                  <span className="arrow-line" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-10 sm:gap-0 pt-2">
            <div className="sm:pr-10">
              <div className="font-bold text-[clamp(2.85rem,4.6vw,4.5rem)] leading-none tracking-[-0.03em] text-[#F59E0B] tabular-nums">
                4.5 MB
              </div>
              <div className="text-[16px] font-medium text-[#0D0F12] mt-3">
                static ARM64 Go daemon (.tar.gz)
              </div>
            </div>
            <div className="sm:pl-10 sm:pr-10 sm:border-l sm:border-[#ECE6E4]">
              <div className="font-bold text-[clamp(2.85rem,4.6vw,4.5rem)] leading-none tracking-[-0.03em] text-[#F59E0B] tabular-nums">
                99.77%
              </div>
              <div className="text-[16px] font-medium text-[#0D0F12] mt-3">
                delta saved on host ONNX (7.32% zip&nbsp;.pt)
              </div>
            </div>
            <div className="sm:pl-10 sm:border-l sm:border-[#ECE6E4]">
              <div className="font-bold text-[clamp(2.85rem,4.6vw,4.5rem)] leading-none tracking-[-0.03em] text-[#F59E0B] tabular-nums">
                6
              </div>
              <div className="text-[16px] font-medium text-[#0D0F12] mt-3">
                silicon targets from one manifest
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
