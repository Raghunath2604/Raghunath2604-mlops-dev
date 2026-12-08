import React, { useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, Check, Copy, Maximize2, Pause, Play, Terminal, X } from 'lucide-react';
import { HeroThreeCanvas } from './HeroThreeCanvas';

const VIDEO_CHAPTERS = [
  { id: 'compile', label: '01 Compile ×6', time: 1.0, end: 3.8 },
  { id: 'delta', label: '02 Delta OTA', time: 5.0, end: 7.8 },
  { id: 'guard', label: '03 294ms Guard', time: 9.0, end: 11.8 },
  { id: 'copilot', label: '04 Fleet Copilot', time: 13.0, end: 16.0 },
];

export function HeroSection({ preview }) {
  const heroRef = useRef(null);
  const videoRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const hardwareY = useTransform(scrollYProgress, [0, 1], [0, -14]);
  const [playing, setPlaying] = useState(true);
  const [activeBeat, setActiveBeat] = useState('compile');
  const [modalOpen, setModalOpen] = useState(false);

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

  const togglePlayback = () => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      v.autoplay = false;
      v.pause();
      setPlaying(false);
    } else {
      v.autoplay = true;
      v.play().catch(() => {});
      setPlaying(true);
    }
  };

  const jumpChapter = (ch) => {
    const v = videoRef.current;
    setActiveBeat(ch.id);
    if (!v) return;
    v.currentTime = ch.time;
    v.play().catch(() => {});
    setPlaying(true);
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    const matched = VIDEO_CHAPTERS.find((c) => t >= c.time - 0.5 && t < c.end);
    if (matched && matched.id !== activeBeat) {
      setActiveBeat(matched.id);
    }
  };

  const liveNodes = preview?.fleet_summary?.total_devices ?? preview?.devices?.length ?? 4;
  const edAlgo = preview?.signing_key?.algorithm || 'Ed25519';

  return (
    <section
      id="overview"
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
            Edge AI Control Plane
          </div>

          <h1 className="hero-h font-display font-bold text-[clamp(2.6rem,4.7vw,4.15rem)] leading-[1.03] tracking-[-0.04em] text-[#111214]">
            Compile once.{' '}
            <span className="block">
              Never <span className="font-serif-accent font-normal text-[clamp(2.9rem,5.1vw,4.5rem)]">brick</span> the edge.
            </span>
          </h1>

          <p className="text-[16px] text-[#4D515A] max-w-[500px] leading-[1.6]">
            Deploy models once across NVIDIA Jetson, Hailo-8, Rockchip RK3588, OpenVINO, CoreML,
            and quantized <strong className="text-[#111214] font-semibold">GGUF + LoRA runtimes</strong>.
            Ship 97.1% smaller binary deltas with 294ms deterministic local rollback.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a href="/#pricing" className="cta-primary">
              <span>Deploy first node</span>
              <ArrowRight size={15} />
            </a>
            <a href="/#hardware" className="cta-ash">
              Inspect real boards
            </a>
          </div>

          {/* Grounded Single-Line Installer Control */}
          <div className="pt-2 space-y-2 max-w-[490px]">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono-tech text-[11px] text-[#6E727C]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Terminal size={12} className="text-[#FF5A1F]" /> Open-source Go agent (&lt;8 MB) · Apache 2.0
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

        {/* Right Architectural 3D Product Film Showcase (Zero AI Watermarks) */}
        <div className="lg:col-span-6 relative">
          <div className="rounded-[22px] overflow-hidden bg-[#EAE8E3] border border-black/12 shadow-[0_32px_78px_-34px_rgba(17,18,20,0.22)]">
            <div className="relative aspect-[16/11] bg-[#EAE8E3] overflow-hidden flex items-center justify-center">
              <HeroThreeCanvas />

              <motion.div
                style={{ y: hardwareY }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.45 }}
                className="relative z-10 w-full h-full"
              >
                <video
                  ref={videoRef}
                  src="/hero-reel.mp4"
                  poster="/hero-hardware.jpg"
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  onTimeUpdate={handleTimeUpdate}
                  aria-label="3D hardware product animation demonstrating multi-silicon compilation, bsdiff4 delta OTA, and 294ms rollback"
                  className="w-full h-full object-contain block"
                />
              </motion.div>

              {/* Quiet Floating Top-Right Playback Controls */}
              <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={togglePlayback}
                  aria-label={playing ? 'Pause 3D product animation' : 'Play 3D product animation'}
                  className="w-8 h-8 rounded-lg bg-white/86 hover:bg-white backdrop-blur-md border border-black/10 text-[#111214] grid place-items-center cursor-pointer transition-colors"
                >
                  {playing ? <Pause size={13} /> : <Play size={13} />}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  aria-label="Expand full 3D workflow film"
                  className="h-8 px-2.5 rounded-lg bg-white/86 hover:bg-white backdrop-blur-md border border-black/10 text-[#111214] font-mono-tech text-[10px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Maximize2 size={11} /> Full 3D
                </button>
              </div>
            </div>

            {/* Interactive 3D Chapter Scrubber & Live Node Telemetry Strip */}
            <div className="bg-[#FAF9F6] border-t border-black/8 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {VIDEO_CHAPTERS.map((ch) => {
                  const isActive = activeBeat === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => jumpChapter(ch)}
                      className={`px-2 py-1 rounded-md font-mono-tech text-[10px] transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#111214] text-white font-semibold'
                          : 'text-[#52565F] hover:bg-black/5 hover:text-[#111214]'
                      }`}
                    >
                      {ch.label}
                    </button>
                  );
                })}
              </div>

              <div className="hidden sm:flex items-center gap-2 font-mono-tech text-[10px] text-[#52565F]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#135D33]" />
                <span>
                  {liveNodes} nodes synced &middot; {edAlgo}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Widescreen 3D Production Film Lightbox */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="mlopsde.me 3D Product Walkthrough"
          className="fixed inset-0 z-50 bg-[#111214]/82 backdrop-blur-md flex items-center justify-center p-4 md:p-8"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-[1040px] rounded-2xl overflow-hidden bg-[#EAE8E3] border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-[#FAF9F6] border-b border-black/10 font-mono-tech text-xs text-[#111214]">
              <span className="font-semibold">mlopsde.me — Full 3D System Walkthrough</span>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-md hover:bg-black/8 cursor-pointer"
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>
            <video
              src="/demo.mp4"
              controls
              autoPlay
              loop
              playsInline
              className="w-full aspect-video bg-[#EAE8E3] block"
            />
          </div>
        </div>
      )}
    </section>
  );
}
