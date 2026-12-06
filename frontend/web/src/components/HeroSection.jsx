import React, { useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Check, ChevronDown, Copy, Terminal } from 'lucide-react';
import { HeroThreeCanvas } from './HeroThreeCanvas';

export function HeroSection({ preview }) {
  const heroRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const hardwareY = useTransform(scrollYProgress, [0, 1], [0, -28]);
  const [scrollProgNum, setScrollProgNum] = useState(0);

  React.useEffect(() => {
    return scrollYProgress.on('change', (v) => setScrollProgNum(v));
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

  const liveNodes = preview?.fleet_summary?.total_devices ?? preview?.devices?.length ?? 4;
  const edAlgo = preview?.signing_key?.algorithm || 'Ed25519';

  return (
    <section
      ref={heroRef}
      className="band-stone relative min-h-[88vh] pt-24 md:pt-28 pb-10 flex flex-col justify-between overflow-hidden"
    >
      {/* Monumental quiet Pixelcore bitmap watermark spanning background (desktop only for clean mobile hierarchy) */}
      <div
        aria-hidden="true"
        className="bitmap-watermark hidden lg:block absolute inset-x-0 top-[46%] -translate-y-1/2 text-center text-[clamp(6rem,17vw,14rem)] leading-none"
      >
        mlopsde
      </div>

      {/* Main Open Full-Bleed Canvas */}
      <div className="relative z-10 max-w-[1340px] w-full mx-auto px-5 md:px-10 flex-1 grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-6">
        {/* Left Industrial Editorial Column */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5 space-y-6"
        >
          <div className="flex items-center gap-3 font-mono-tech text-[11px] tracking-[0.08em] text-[#52565F]">
            <span className="text-[#FF5A1F] font-semibold">[ 1 / 6 ]</span>
            <span>PHYSICAL AI INFRASTRUCTURE</span>
          </div>

          <h1 className="hero-h font-display font-bold text-[clamp(2.5rem,4.9vw,4.15rem)] leading-[1.02] text-[#111214]">
            COMPILE ONCE.{' '}
            <span className="block">
              NEVER <span className="font-serif-accent text-[clamp(2.8rem,5.4vw,4.5rem)] font-normal">Brick</span> THE EDGE.
            </span>
          </h1>

          <p className="text-[15.5px] text-[#4D515A] max-w-[460px] leading-relaxed">
            One unified control plane for NVIDIA Jetson, Hailo-8 HEF, Rockchip RK3588, OpenVINO,
            Apple CoreML, and quantized <strong className="text-[#111214] font-semibold">GGUF + LoRA SLMs</strong>.
            Ship 97.1% smaller deltas and recover faults locally in{' '}
            <span className="font-mono-tech font-semibold text-[#111214]">294ms</span>.
          </p>

          {/* Pixelcore Chevron CTA Strip */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a href="/#pricing" className="cta-primary">
              <span>DEPLOY FIRST NODE</span>
              <span className="font-mono-tech text-xs bg-black/15 rounded px-1.5 py-0.5">&gt;&gt;</span>
            </a>
            <a href="/#compiler" className="cta-ash">
              LIVE COMPILER
            </a>
          </div>

          {/* Slim Single-Line CLI Install Pill */}
          <div className="pt-2 space-y-2 max-w-[470px]">
            <div className="flex items-center gap-3 font-mono-tech text-[10px] tracking-wider text-[#6E727C]">
              <span className="inline-flex items-center gap-1">
                <Terminal size={11} className="text-[#FF5A1F]" /> &lt;8 MB APACHE 2.0 AGENT
              </span>
              <div className="flex gap-2">
                {[
                  { id: 'standard', label: 'install' },
                  { id: 'dryrun', label: '--dry-run' },
                  { id: 'probe', label: '--probe-only' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInstallMode(m.id)}
                    className={`cursor-pointer underline-offset-4 ${
                      installMode === m.id ? 'text-[#111214] underline font-bold' : 'hover:text-[#111214]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 bg-white/75 backdrop-blur-sm rounded-[10px] px-3.5 py-2.5 border border-[rgba(17,18,20,0.08)]">
              <code className="font-mono-tech text-[11.5px] text-[#111214] truncate">
                {installCommands[installMode]}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="p-1.5 rounded-md hover:bg-[#EAE8E3] text-[#111214] shrink-0 cursor-pointer transition-colors"
                aria-label="Copy install command"
              >
                {copied ? <Check size={14} className="text-[#135D33]" /> : <Copy size={14} />}
              </button>
            </div>
          </div>
        </motion.div>

        {/* Right Industrial Photography Centerpiece + Restrained WebGL Field */}
        <div className="lg:col-span-7 relative min-h-[360px] md:min-h-[480px] flex items-center justify-center">
          <HeroThreeCanvas scrollProgress={scrollProgNum} />

          <motion.div
            style={{ y: hardwareY }}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-[660px]"
          >
            <img
              src="/hero-hardware.jpg"
              alt="Industrial edge AI compute camera module with anodized heatsink and calibration dial"
              fetchPriority="high"
              decoding="async"
              className="w-full h-auto object-contain hardware-blend-mask select-none pointer-events-none"
            />

            {/* Minimal Floating Studio Callouts (Zero Clutter) */}
            <div className="hidden sm:flex items-center gap-2.5 absolute top-5 right-6 bg-white/85 backdrop-blur-md rounded-full px-3.5 py-1.5 shadow-sm border border-black/5">
              <span className="w-2 h-2 rounded-full bg-[#FF5A1F]" />
              <span className="font-mono-tech text-[11px] font-semibold text-[#111214]">
                294ms rollback &middot; {edAlgo}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-2.5 absolute bottom-6 left-6 bg-white/85 backdrop-blur-md rounded-full px-3.5 py-1.5 shadow-sm border border-black/5">
              <span className="w-2 h-2 rounded-full bg-[#135D33]" />
              <span className="font-mono-tech text-[11px] font-medium text-[#111214]">
                {liveNodes} live sandbox nodes &middot; 6 silicons
              </span>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Bottom Center Pixelcore Scroll Cue */}
      <div className="relative z-10 max-w-[1340px] w-full mx-auto px-5 md:px-10 pt-6 flex items-center justify-between text-xs text-[#52565F]">
        <a
          href="#compiler"
          className="mx-auto inline-flex items-center gap-2 px-5 py-2 rounded-t-2xl bg-white/70 hover:bg-white text-[#111214] font-mono-tech text-[11px] transition-colors"
        >
          <ChevronDown size={13} className="text-[#FF5A1F]" />
          Scroll to explore architecture
        </a>
      </div>
    </section>
  );
}
