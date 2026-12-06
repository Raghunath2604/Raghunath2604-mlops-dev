import React, { useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, Check, Copy, Terminal } from 'lucide-react';
import { HeroThreeCanvas } from './HeroThreeCanvas';

export function HeroSection({ preview }) {
  const heroRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const hardwareY = useTransform(scrollYProgress, [0, 1], [0, -18]);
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
      className="band-stone relative pt-28 md:pt-32 pb-16 md:pb-24 overflow-hidden border-b border-black/8"
    >
      <div className="max-w-[1320px] w-full mx-auto px-5 md:px-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-12">
        {/* Left Calm Editorial Typography Column */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6 space-y-6"
        >
          <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#6E727C]">
            Physical AI Infrastructure
          </div>

          <h1 className="hero-h font-display font-bold text-[clamp(2.6rem,4.7vw,4.15rem)] leading-[1.03] tracking-[-0.04em] text-[#111214]">
            Compile once.{' '}
            <span className="block">
              Never <span className="font-serif-accent font-normal text-[clamp(2.9rem,5.1vw,4.5rem)]">brick</span> the edge.
            </span>
          </h1>

          <p className="text-[16px] text-[#4D515A] max-w-[500px] leading-[1.6]">
            One control plane for NVIDIA Jetson, Hailo-8, Rockchip RK3588, OpenVINO, CoreML, and
            quantized <strong className="text-[#111214] font-semibold">GGUF + LoRA models</strong>.
            Ship 97.1% smaller binary deltas with 294ms deterministic local rollback.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a href="/#pricing" className="cta-primary">
              <span>Deploy first node</span>
              <ArrowRight size={15} />
            </a>
            <a href="/#compiler" className="cta-ash">
              Inspect compiler
            </a>
          </div>

          {/* Grounded Single-Line Installer Control */}
          <div className="pt-2 space-y-2 max-w-[490px]">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono-tech text-[11px] text-[#6E727C]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Terminal size={12} className="text-[#FF5A1F]" /> Apache 2.0 Go agent (&lt;8 MB)
              </span>
              <div className="flex gap-3 whitespace-nowrap">
                {[
                  { id: 'standard', label: 'install' },
                  { id: 'dryrun', label: '--dry-run' },
                  { id: 'probe', label: '--probe-only' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInstallMode(m.id)}
                    className={`cursor-pointer transition-colors ${
                      installMode === m.id ? 'text-[#111214] underline underline-offset-4 font-semibold' : 'hover:text-[#111214]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 bg-white rounded-[10px] px-3.5 py-2.5 border border-black/10 shadow-[0_2px_10px_-6px_rgba(17,18,20,0.12)]">
              <code className="font-mono-tech text-[12px] text-[#111214] truncate">
                {installCommands[installMode]}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="p-1.5 rounded-md hover:bg-[#F4F3EE] text-[#4D515A] hover:text-[#111214] shrink-0 cursor-pointer transition-colors"
                aria-label="Copy install command"
              >
                {copied ? <Check size={14} className="text-[#135D33]" /> : <Copy size={14} />}
              </button>
            </div>
          </div>
        </motion.div>

        {/* Right Architectural Hardware Stage (Clean Framed Studio Photo + Orbital Field + Restrained Glass Bar) */}
        <div className="lg:col-span-6 relative">
          <div className="relative rounded-[22px] overflow-hidden bg-[#DDDAD2] border border-black/10 shadow-[0_28px_70px_-34px_rgba(17,18,20,0.18)] aspect-[16/11] flex items-center justify-center">
            <HeroThreeCanvas scrollProgress={scrollProgNum} />

            <motion.div
              style={{ y: hardwareY }}
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full h-full"
            >
              <img
                src="/hero-hardware.jpg"
                alt="Industrial edge AI compute camera unit with machined cooling fins and calibration dial"
                fetchPriority="high"
                decoding="async"
                className="w-full h-full object-cover object-center select-none pointer-events-none"
              />
            </motion.div>

            {/* Restrained Frosted Telemetry Readout Bar */}
            <div className="hidden sm:flex items-center justify-between gap-3 absolute inset-x-4 bottom-4 z-20 bg-white/80 backdrop-blur-md rounded-xl px-4 py-2.5 border border-black/8 font-mono-tech text-[11px] text-[#111214]">
              <span className="inline-flex items-center gap-2 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#135D33]" />
                {liveNodes} sandbox nodes synced
              </span>
              <span className="text-[#52565F]">294ms recovery &middot; {edAlgo}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
