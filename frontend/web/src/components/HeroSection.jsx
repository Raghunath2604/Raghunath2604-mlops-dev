import React, { useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Check, ChevronDown, Copy, KeyRound, ShieldCheck, Terminal } from 'lucide-react';
import { HeroThreeCanvas } from './HeroThreeCanvas';

export function HeroSection({ preview }) {
  const heroRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const cardY = useTransform(scrollYProgress, [0, 1], [0, -32]);
  const [scrollProgNum, setScrollProgNum] = useState(0);

  React.useEffect(() => {
    return scrollYProgress.on('change', (latest) => setScrollProgNum(latest));
  }, [scrollYProgress]);

  const [installMode, setInstallMode] = useState('standard');
  const [copied, setCopied] = useState(false);

  const installCommands = {
    standard: 'curl -fsSL https://mlopsde.me/install.sh | sh',
    dryrun: 'curl -fsSL https://mlopsde.me/install.sh | sh -s -- --dry-run',
    probe: 'curl -fsSL https://mlopsde.me/install.sh | sh -s -- --probe-only',
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(installCommands[installMode]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const edPub = preview?.signing_key?.public_key_ed25519
    ? `${preview.signing_key.public_key_ed25519.slice(0, 16)}...${preview.signing_key.public_key_ed25519.slice(-8)}`
    : 'syncing Ed25519 key...';
  const liveDevicesCount = preview?.fleet_summary?.total_devices ?? preview?.devices?.length ?? 4;

  return (
    <section
      ref={heroRef}
      className="relative pt-28 md:pt-32 pb-12 px-4 md:px-8 atelier-grid-bg overflow-hidden"
    >
      <div className="max-w-[1260px] mx-auto">
        {/* Outer Architectural Frame inspired by Agent OS + Pixelcore */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="atelier-frame relative px-5 sm:px-8 md:px-12 pt-8 pb-10 overflow-hidden"
        >
          {/* Top Technical Metadata Row */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[rgba(17,18,20,0.08)]">
            <div className="flex items-center gap-3">
              <span className="font-mono-tech text-xs font-semibold text-[#FF5A1F] tracking-wider">
                [ 01 / 06 ]
              </span>
              <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#828690]">
                Edge AI Control Plane &middot; Apache 2.0 Go Daemon
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono-tech text-[#4D515A]">
              <ShieldCheck size={14} className="text-[#135D33]" />
              <span>Ed25519 Signed &middot; &lt;8 MB Binary</span>
            </div>
          </div>

          {/* Center Editorial Headline + Restrained Hardware Stage */}
          <div className="relative pt-8 md:pt-12">
            {/* Editorial Title Row */}
            <div className="max-w-[820px] mx-auto text-center relative z-10">
              <h1 className="hero-h font-display font-bold text-[clamp(2.4rem,5.4vw,4.35rem)] leading-[1.03] text-[#111214]">
                The Edge OS for{' '}
                <span className="font-serif-accent text-[clamp(2.65rem,5.8vw,4.7rem)] text-[#111214]">
                  Physical AI
                </span>
              </h1>
              <p className="mt-4 text-[15px] md:text-[17px] text-[#4D515A] max-w-[630px] mx-auto leading-relaxed">
                Compile once across TensorRT, Hailo HEF, Rockchip RK3588, OpenVINO, CoreML, and
                quantized <span className="text-[#111214] font-medium">GGUF / LoRA SLMs</span>. Ship
                97.1% smaller binary deltas and roll back thermal or drift faults locally in{' '}
                <span className="font-mono-tech text-[#111214] font-semibold">294ms</span>.
              </p>

              {/* CTA Strip */}
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <a href="/#pricing" className="cta-primary">
                  <span>Deploy First Node</span>
                  <span className="font-mono-tech text-xs bg-white/20 rounded-full px-2 py-0.5">
                    &gt;&gt;
                  </span>
                </a>
                <a href="/#compiler" className="cta-ash">
                  Try 6-Silicon Compiler
                </a>
              </div>
            </div>

            {/* Restrained Three.js Stage + Peripheral Frosted Cards (Zero Visual Clutter) */}
            <div className="relative mt-6 md:mt-8 rounded-2xl border border-[rgba(17,18,20,0.08)] bg-gradient-to-b from-[#FAF9F6] to-[#EFECE5] px-4 py-4 md:py-6 overflow-hidden">
              {/* Subtle Halftone Architectural Watermark */}
              <div
                aria-hidden="true"
                className="bitmap-watermark absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[clamp(4.5rem,13vw,9.5rem)] leading-none"
              >
                mlopsde
              </div>

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-6">
                {/* Left Floating Card: Live Sandbox Pulse */}
                <motion.div
                  style={{ y: cardY }}
                  className="lg:col-span-3 order-2 lg:order-1 bg-white/85 backdrop-blur-md border border-[rgba(17,18,20,0.09)] rounded-2xl p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#828690]">
                      Control Plane
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DFF3E4] text-[#135D33] font-mono-tech text-[10px] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
                      {preview?.health?.status?.toUpperCase() || 'ONLINE'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="rounded-xl bg-[#F5F4F0] p-2.5">
                      <div className="font-mono-tech text-[10px] text-[#828690]">ROLLBACK</div>
                      <div className="font-mono-tech text-base font-bold text-[#111214]">294ms</div>
                    </div>
                    <div className="rounded-xl bg-[#F5F4F0] p-2.5">
                      <div className="font-mono-tech text-[10px] text-[#828690]">SANDBOX NODES</div>
                      <div className="font-mono-tech text-base font-bold text-[#111214]">
                        {liveDevicesCount} active
                      </div>
                    </div>
                  </div>
                  <div className="pt-1 border-t border-[rgba(17,18,20,0.07)] flex items-center gap-2 text-[11px] font-mono-tech text-[#52565F]">
                    <KeyRound size={12} className="text-[#FF5A1F] shrink-0" />
                    <span className="truncate">{edPub}</span>
                  </div>
                </motion.div>

                {/* Center: Three.js Multi-Silicon Hardware Module */}
                <div className="lg:col-span-6 order-1 lg:order-2">
                  <HeroThreeCanvas scrollProgress={scrollProgNum} />
                </div>

                {/* Right Frosted Install Panel */}
                <motion.div
                  style={{ y: cardY }}
                  className="lg:col-span-3 order-3 bg-[#111214]/92 backdrop-blur-md text-white rounded-2xl p-4 shadow-lg border border-white/10 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] text-white/80">
                      <Terminal size={13} className="text-[#FF5A1F]" />
                      Install Agent
                    </span>
                    <a
                      href="/install.sh"
                      className="font-mono-tech text-[10px] text-white/60 hover:text-white underline"
                    >
                      inspect .sh
                    </a>
                  </div>

                  <div className="flex gap-1 bg-white/10 rounded-lg p-1 text-[10px] font-mono-tech">
                    {[
                      { id: 'standard', label: 'Install' },
                      { id: 'dryrun', label: '--dry-run' },
                      { id: 'probe', label: '--probe-only' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setInstallMode(tab.id)}
                        className={`flex-1 py-1 rounded-md transition-colors cursor-pointer ${
                          installMode === tab.id
                            ? 'bg-white text-[#111214] font-semibold'
                            : 'text-white/70 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-xl bg-black/50 border border-white/10 p-2.5 font-mono-tech text-[11px] text-[#E6E8EC] break-all leading-relaxed">
                    {installCommands[installMode]}
                  </div>

                  <button
                    type="button"
                    onClick={handleCopy}
                    className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#EB4C12] text-white font-mono-tech text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    {copied ? 'Copied to clipboard' : 'Copy verified CLI'}
                  </button>
                </motion.div>
              </div>
            </div>

            {/* Bottom Scroll Cue Notch */}
            <div className="mt-6 flex justify-center">
              <a
                href="#compiler"
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#EAE8E1] hover:bg-[#E0DDD4] text-[#4D515A] text-xs font-mono-tech transition-colors"
              >
                <ChevronDown size={14} className="text-[#FF5A1F]" />
                Scroll to inspect architecture frames
              </a>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
