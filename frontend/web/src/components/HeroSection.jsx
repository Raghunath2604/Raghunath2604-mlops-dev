import React, { useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Copy, Cpu, Layers, ShieldCheck } from 'lucide-react';
import { useCountUp, useInViewOnce, useReducedMotion } from '../lib/useScrollMotion';
import { HERO_CARDS, Hero3DCanvas } from './Hero3DCanvas';

const PROOF_STRIP = [
  { icon: ShieldCheck, title: 'Ed25519 Signed OTA', sub: 'SHA-256 & CycloneDX 1.5 SBOM' },
  { icon: Layers, title: 'Apache 2.0 Go Agent', sub: 'v0.8.1 · 19 immutable release assets' },
  { icon: Cpu, title: 'BSP & Driver ABI Gate', sub: 'Blocks bad rollouts pre-download' },
  { icon: CheckCircle2, title: 'ARM64 Verified in CI', sub: '84 SDK / 131 pytest · field CSVs pending' },
];

export function HeroSection() {
  const hubRef = useRef(null);
  const kpiRef = useRef(null);
  const [activeCard, setActiveCard] = useState(1); // Start focused on center ABI Gate card
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [pulseCopy, setPulseCopy] = useState(false);
  const [cutawayTilt, setCutawayTilt] = useState({ rx: 0, ry: 0 });
  const installCmd = 'curl -fsSL https://mlopsde.me/install.sh | sh';
  const reducedMotion = useReducedMotion();

  const hubInView = useInViewOnce(hubRef);
  const kpiInView = useInViewOnce(kpiRef);

  const daemonMb = useCountUp(4.5, 1, kpiInView, 1000, 0);
  const deltaPct = useCountUp(99.77, 2, kpiInView, 1200, 150);
  const targetCount = useCountUp(6, 0, kpiInView, 900, 300);

  const handleCopyCmd = () => {
    try { navigator.clipboard.writeText(installCmd); } catch {}
    setCopiedCmd(true);
    setPulseCopy(true);
    setTimeout(() => setPulseCopy(false), 550);
    setTimeout(() => setCopiedCmd(false), 1800);
  };

  const handleCutawayMove = (e) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setCutawayTilt({ rx: -ny * 8, ry: nx * 10 });
  };

  const focused = HERO_CARDS[activeCard];

  return (
    <>
      {/* 1. Carbon Night Interactive Three.js 3D Hero (60% #0A0D12 · 30% #121824 · 10% #FD562A) */}
      <section
        id="overview"
        data-testid="hero-media-frame"
        className="relative mt-[72px] w-full bg-[#0A0D12] text-[#F2F4F8] overflow-hidden border-b border-white/[0.06]"
      >
        {/* Subtle 8px architectural coordinate grid + vermilion ambient glow */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-[0.18]"
          style={{
            backgroundImage: 'radial-gradient(rgba(242,244,248,0.28) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
            maskImage: 'radial-gradient(ellipse 75% 70% at 65% 45%, #000 35%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 75% 70% at 65% 45%, #000 35%, transparent 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 right-[10%] w-[560px] h-[360px] rounded-full blur-[120px] pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(253,86,42,0.28) 0%, transparent 70%)' }}
        />

        <div className="relative z-10 max-w-[1320px] mx-auto px-6 sm:px-8 py-8 sm:py-12 md:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left: Calm, commanding 3-voice typography + tactile actions */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/15 bg-white/[0.04] font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#CBD5E1]">
              <span className="w-2 h-2 rounded-full bg-[#FD562A]" aria-hidden="true" />
              <span>Apache 2.0 · v0.8.1 · Offline-First</span>
            </div>

            <h1 className="hero-h font-display font-bold text-[clamp(2.5rem,5vw,4.35rem)] leading-[1.06] tracking-[-0.035em] text-[#F2F4F8]">
              Engineered for Edge AI.{' '}
              <span className="text-[#FD562A]">Built for Real&nbsp;Fleets.</span>
            </h1>

            <p className="text-[16px] sm:text-[17px] leading-[1.65] text-[#B4BECC] max-w-[56ch]">
              Software-only control plane and static Go daemon. Ship Ed25519-signed binary deltas,
              block incompatible driver ABIs pre-download, and roll back locally on Jetson, RPi 5,
              RK3588, or x86 IPCs.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a href="/dashboard" className="cta-brand">
                <span>Deploy First Node</span>
                <ArrowRight size={16} />
              </a>
              <a href="/docs" className="cta-outline-dark">
                Read the docs
              </a>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleCopyCmd}
                aria-label="Copy quickstart install command"
                className={`seg-inline w-full sm:w-auto max-w-full inline-flex items-center justify-between sm:justify-start gap-3 bg-[#121824] hover:bg-[#171F2E] border rounded-full px-4 h-[44px] font-mono-tech text-[12px] cursor-pointer transition-all active:scale-[0.97] ${
                  copiedCmd ? 'border-[#10B981] text-[#6EE7B7]' : 'border-white/15 hover:border-[#FD562A] text-[#F2F4F8]'
                } ${pulseCopy ? 'copy-pulse' : ''}`}
              >
                <span className="truncate">
                  <span className="text-[#FD562A] mr-2">$</span>
                  {installCmd}
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0 text-[11px] uppercase tracking-[0.08em]">
                  {copiedCmd ? (
                    <>
                      <Check size={14} className="text-[#10B981]" />
                      <span className="text-[#6EE7B7]">Copied</span>
                    </>
                  ) : (
                    <Copy size={14} className="text-white/60" />
                  )}
                </span>
              </button>
            </div>
          </div>

          {/* Right: Real WebGL Three.js Interactive 3D Hardware Cards */}
          <div className="lg:col-span-6 space-y-4">
            <Hero3DCanvas activeIdx={activeCard} onSelectCard={setActiveCard} />

            {/* Tactile click-responsive card switcher + live technical readout */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2" role="tablist" aria-label="Edge architecture card focus">
                {HERO_CARDS.map((card, idx) => {
                  const isAct = idx === activeCard;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      role="tab"
                      aria-selected={isAct}
                      onClick={() => setActiveCard(idx)}
                      className={`seg-inline px-4 h-10 rounded-full font-mono-tech text-[11px] uppercase tracking-[0.08em] font-semibold cursor-pointer border transition-all active:scale-[0.95] ${
                        isAct
                          ? 'bg-[#D93D16] border-[#D93D16] text-white'
                          : 'bg-[#121824] border-white/15 text-[#9AA4B2] hover:border-[#FD562A]/70 hover:text-white'
                      }`}
                    >
                      {card.eyebrow.split('·')[0].trim()}
                    </button>
                  );
                })}
              </div>
              <p className="text-[13px] leading-[1.55] text-[#9AA4B2] text-center lg:text-left min-h-[40px]">
                {focused.summary}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. GSAP ScrollTrigger Night -> Dawn Atmosphere Band ("raat se subah ho jaye") */}
      <section
        id="dawn-band"
        data-dawn-phase="night"
        className="relative overflow-hidden bg-[#0A0D12] py-20 md:py-24"
        style={{
          '--dawn-horizon': 0.9,
          '--dawn-text': '#F8FAFC',
          '--dawn-sub': 'rgba(242, 244, 248, 0.78)',
          '--dawn-card-bg': 'rgba(12, 18, 28, 0.78)',
          '--dawn-card-border': 'rgba(255, 255, 255, 0.14)',
        }}
      >
        <div aria-hidden="true" className="dawn-horizon-glow absolute inset-0" />
        <div className="relative z-10 max-w-[1320px] mx-auto px-6 sm:px-8 space-y-12">
          <div className="max-w-[680px]">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.14em] font-semibold transition-colors duration-300" style={{ color: 'var(--dawn-eyebrow, #FD562A)' }}>
              From Dark Floor to Verified Fleet
            </div>
            <h2
              className="mt-3 font-display font-bold text-[clamp(2rem,3.6vw,3rem)] leading-[1.1] tracking-[-0.028em] transition-colors duration-300"
              style={{ color: 'var(--dawn-text)' }}
            >
              One static daemon bridges air-gapped reality and cloud control.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {PROOF_STRIP.map(({ icon: Icon, title, sub }) => (
              <div
                key={title}
                data-gsap-reveal
                className="flex items-start gap-4 p-6 rounded-[16px] border backdrop-blur-sm transition-all duration-300 hover:-translate-y-1"
                style={{
                  backgroundColor: 'var(--dawn-card-bg)',
                  borderColor: 'var(--dawn-card-border)',
                }}
              >
                <div className="shrink-0 mt-0.5 text-[#FD562A]" aria-hidden="true">
                  <Icon size={24} strokeWidth={1.7} />
                </div>
                <div>
                  <div className="font-display font-bold text-[15px] leading-snug transition-colors duration-300" style={{ color: 'var(--dawn-text)' }}>
                    {title}
                  </div>
                  <div className="text-[13.5px] mt-1 leading-snug transition-colors duration-300" style={{ color: 'var(--dawn-sub)' }}>
                    {sub}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Alabaster Day Innovation Hub + 3D-Interactive Cutaway + Crisp KPIs (8pt grid) */}
      <section className="bg-[#F6F7F9] text-[#0D0F12] py-20 md:py-28 border-t border-[#E2E6EC]">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8 space-y-16 md:space-y-24">
          <div ref={hubRef} className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#646E7E] font-semibold">
                Control Plane Overview
              </div>
              <h2 className="font-display font-bold text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.1] tracking-[-0.028em] text-[#0D0F12]">
                The <span className={`brand-pill brand-pill-anim ${hubInView ? 'is-visible' : ''}`}>control plane</span>{' '}
                for physical AI fleets.
              </h2>
              <p className="text-[16px] sm:text-[17px] leading-[1.65] text-[#475060] max-w-[54ch]">
                Ship Ed25519-signed binary deltas, gate driver mismatches before download, and
                recover faulty models locally across NVIDIA Jetson, Raspberry Pi 5 + Hailo-8,
                Rockchip RK3588, OpenVINO, and Apple Silicon.
              </p>
              <div className="flex flex-wrap items-center gap-6 pt-2">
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
                className="hw-3d-object rounded-[24px] overflow-hidden bg-white border border-[#E2E6EC] p-4 shadow-[0_24px_64px_-32px_rgba(10,13,18,0.18)]"
                style={{ transform: `rotateX(${cutawayTilt.rx.toFixed(2)}deg) rotateY(${cutawayTilt.ry.toFixed(2)}deg)` }}
              >
                <img
                  src="/studio/cutaway-module.webp"
                  alt="Cutaway 3D render of an anodized aluminum edge AI compute module revealing silicon accelerator and copper heat-pipe"
                  width="1200"
                  height="675"
                  loading="eager"
                  decoding="async"
                  className="w-full h-auto block object-contain rounded-[16px]"
                />
              </div>
            </div>
          </div>

          <div ref={kpiRef} className="grid grid-cols-1 sm:grid-cols-3 gap-8 pt-2">
            <div data-gsap-reveal className="bg-white border border-[#E2E6EC] rounded-[16px] p-8 transition-transform duration-200 hover:-translate-y-1">
              <div className="font-display font-bold text-[clamp(2.75rem,4.4vw,4rem)] leading-none tracking-[-0.03em] text-[#D93D16] tabular-nums">
                {daemonMb.toFixed(1)} MB
              </div>
              <div className="font-display text-[16px] font-bold text-[#0D0F12] mt-4">
                static ARM64 Go daemon (.tar.gz)
              </div>
            </div>
            <div data-gsap-reveal className="bg-white border border-[#E2E6EC] rounded-[16px] p-8 transition-transform duration-200 hover:-translate-y-1">
              <div className="font-display font-bold text-[clamp(2.75rem,4.4vw,4rem)] leading-none tracking-[-0.03em] text-[#D93D16] tabular-nums">
                {deltaPct.toFixed(2)}%
              </div>
              <div className="font-display text-[16px] font-bold text-[#0D0F12] mt-4">
                delta saved on host ONNX (7.32% zip&nbsp;.pt)
              </div>
            </div>
            <div data-gsap-reveal className="bg-white border border-[#E2E6EC] rounded-[16px] p-8 transition-transform duration-200 hover:-translate-y-1">
              <div className="font-display font-bold text-[clamp(2.75rem,4.4vw,4rem)] leading-none tracking-[-0.03em] text-[#D93D16] tabular-nums">
                {targetCount}
              </div>
              <div className="font-display text-[16px] font-bold text-[#0D0F12] mt-4">
                silicon targets from one manifest
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
