import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Copy, Maximize2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { HeroThreeCanvas } from './HeroThreeCanvas';
import { PRODUCT_CONFIG } from '../lib/productConfig';

const VIDEO_CHAPTERS = [
  { id: 'compile', num: '01', label: 'Silicon Probe', time: 0.0, end: 9.95 },
  { id: 'delta', num: '02', label: 'Delta OTA', time: 10.0, end: 19.95 },
  { id: 'guard', num: '03', label: '294ms Guard', time: 20.0, end: 29.95 },
  { id: 'copilot', num: '04', label: 'Fleet Sync', time: 30.0, end: 40.0 },
];

const HERO_METRICS = [
  { value: PRODUCT_CONFIG.performance.deltaSavingsPct, label: 'smaller bsdiff4 binary deltas' },
  { value: `${PRODUCT_CONFIG.performance.rollbackMedianMs}ms`, label: 'median Jetson Orin local rollback' },
  { value: '6 targets', label: 'CUDA, Hailo, RKNN, OpenVINO, CoreML, GGUF' },
  { value: 'Apache 2.0', label: 'Ed25519 signed · CycloneDX SBOM' },
];

export function HeroSection({ preview, sessionUser = null }) {
  const heroRef = useRef(null);
  const videoRef = useRef(null);
  const [videoActivated, setVideoActivated] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [activeBeat, setActiveBeat] = useState('compile');
  const [modalOpen, setModalOpen] = useState(false);

  const [osTab, setOsTab] = useState('posix');
  const [installMode, setInstallMode] = useState('standard');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (videoActivated || typeof window === 'undefined') return undefined;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saveData = Boolean(navigator.connection && navigator.connection.saveData);
    if (reduceMotion || saveData) return undefined;

    const activate = () => {
      setVideoActivated(true);
      setPlaying(true);
    };
    const opts = { once: true, passive: true };
    window.addEventListener('pointerdown', activate, opts);
    window.addEventListener('scroll', activate, opts);
    window.addEventListener('keydown', activate, opts);
    window.addEventListener('touchstart', activate, opts);
    return () => {
      window.removeEventListener('pointerdown', activate);
      window.removeEventListener('scroll', activate);
      window.removeEventListener('keydown', activate);
      window.removeEventListener('touchstart', activate);
    };
  }, [videoActivated]);

  const installCommands = {
    posix: {
      standard: 'curl -fsSL https://mlopsde.me/install.sh | sh',
      dryrun: 'curl -fsSL https://mlopsde.me/install.sh | sh -s -- --dry-run',
      probe: 'curl -fsSL https://mlopsde.me/install.sh | sh -s -- --probe-only',
    },
    win: {
      standard: 'irm https://mlopsde.me/install.ps1 | iex',
      dryrun: '& ([scriptblock]::Create((irm https://mlopsde.me/install.ps1))) -DryRun',
      probe: '& ([scriptblock]::Create((irm https://mlopsde.me/install.ps1))) -ProbeOnly',
    },
  };

  const activeCommand = installCommands[osTab][installMode];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCommand);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const openFullFilmModal = () => {
    const v = videoRef.current;
    if (v) {
      v.muted = true;
      v.pause();
    }
    setMuted(true);
    setPlaying(false);
    setModalOpen(true);
  };

  const toggleAudio = () => {
    if (!videoActivated) setVideoActivated(true);
    const v = videoRef.current;
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (v) {
      v.muted = nextMuted;
      if (!nextMuted && v.paused) {
        v.play().catch(() => {});
        setPlaying(true);
      }
    } else if (!nextMuted) {
      setPlaying(true);
    }
  };

  const togglePlayback = () => {
    if (!videoActivated) {
      setVideoActivated(true);
      setPlaying(true);
      return;
    }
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
    if (!videoActivated) setVideoActivated(true);
    const v = videoRef.current;
    setActiveBeat(ch.id);
    if (!v) {
      setPlaying(true);
      return;
    }
    v.currentTime = ch.time;
    v.play().catch(() => {});
    setPlaying(true);
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    const matched = VIDEO_CHAPTERS.find((c) => t >= c.time && t < c.end);
    if (matched && matched.id !== activeBeat) {
      setActiveBeat(matched.id);
    }
  };

  const edAlgo = preview?.signing_key?.algorithm || 'Ed25519';

  return (
    <section
      id="overview"
      ref={heroRef}
      className="band-stone relative pt-24 md:pt-28 lg:pt-32 pb-12 md:pb-16 overflow-hidden border-b border-[rgba(17,18,20,0.09)]"
    >
      <div className="max-w-[1320px] w-full mx-auto px-5 md:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-14">
          {/* Left Calm Series A/B Editorial Column */}
          <div className="lg:col-span-6 space-y-6 min-w-0">
            <a
              href={sessionUser ? '/dashboard' : '/workflow'}
              className="inline-flex items-center gap-2 font-mono-tech text-[11.5px] font-medium text-[#4D515A] hover:text-[#111214] transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#C2410C]" aria-hidden="true" />
              <span>
                {sessionUser
                  ? `Workspace Active · ${String(sessionUser.tier || 'starter').toUpperCase()}`
                  : `v0.8.0 · Apache 2.0 Edge AI Control Plane`}
              </span>
              <ArrowRight size={12} className="text-[#565A63]" />
            </a>

            <h1 className="hero-h font-display font-medium text-[clamp(2.5rem,4.7vw,4.15rem)] leading-[1.01] tracking-[-0.036em] text-[#111214]">
              <span className="block">Compile once.</span>
              <span className="block">
                Never <span className="text-[#C2410C]">brick</span>
              </span>
              <span className="block">the edge.</span>
            </h1>

            <p className="text-[16.5px] md:text-[17.5px] text-[#4D515A] max-w-[490px] leading-[1.55] font-normal">
              Ship models across NVIDIA Jetson, Hailo-8, RK3588, OpenVINO, CoreML, and quantized{' '}
              <span className="text-[#111214] font-medium">GGUF + LoRA</span> runtimes with{' '}
              {PRODUCT_CONFIG.performance.deltaSavingsPct} smaller deltas and atomic local rollback.
            </p>

            {/* Primary & Hairline Ghost CTAs — unified 40px / 6px / weight-500 grammar */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
              {sessionUser ? (
                <>
                  <a href="/dashboard" className="cta-primary !px-3.5 sm:!px-[18px]">
                    <span>Open My Workspace</span>
                    <ArrowRight size={14} />
                  </a>
                  <a href="/dashboard?tab=settings" className="cta-ash !px-3.5 sm:!px-4">
                    API Keys &amp; Token
                  </a>
                </>
              ) : (
                <>
                  <a href="/pricing" className="cta-primary !px-3.5 sm:!px-[18px]">
                    <span>Deploy first node</span>
                    <ArrowRight size={14} />
                  </a>
                  <a href="/#hardware" className="cta-ash !px-3.5 sm:!px-4">
                    Inspect real boards
                  </a>
                </>
              )}
            </div>

            {/* Single Calm Command Bar (zero bloated toggle stack on 375px mobile) */}
            <div className="pt-2 space-y-2 w-full max-w-[500px] min-w-0">
              <div className="flex items-center justify-between gap-1.5 sm:gap-2 bg-white rounded-[6px] pl-2.5 sm:pl-3.5 pr-1 sm:pr-1.5 h-11 border border-[rgba(17,18,20,0.09)] shadow-[0_1px_2px_rgba(17,18,20,0.04)] min-w-0">
                <code className="font-mono-tech text-[10px] sm:text-[12px] tracking-[-0.015em] sm:tracking-normal text-[#111214] overflow-x-auto whitespace-nowrap min-w-0 flex-1">
                  {activeCommand}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="seg-inline w-8 h-8 rounded-[5px] hover:bg-[#F5F4F0] text-[#4D515A] hover:text-[#111214] shrink-0 grid place-items-center cursor-pointer transition-colors"
                  aria-label="Copy install command"
                >
                  {copied ? <Check size={14} className="text-[#135D33]" /> : <Copy size={14} />}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono-tech text-[11px] text-[#565A63]">
                <div className="inline-flex items-center gap-3">
                  {[
                    { id: 'posix', label: 'sh' },
                    { id: 'win', label: 'ps1' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setOsTab(p.id)}
                      className={`seg-inline cursor-pointer transition-colors ${
                        osTab === p.id
                          ? 'text-[#111214] font-medium underline underline-offset-4 decoration-[#C2410C]'
                          : 'hover:text-[#111214]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                  <span className="text-black/20" aria-hidden="true">/</span>
                  {[
                    { id: 'standard', label: 'install' },
                    { id: 'dryrun', label: osTab === 'win' ? '-DryRun' : '--dry-run' },
                    { id: 'probe', label: osTab === 'win' ? '-ProbeOnly' : '--probe-only' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setInstallMode(m.id)}
                      className={`seg-inline cursor-pointer transition-colors whitespace-nowrap ${
                        installMode === m.id
                          ? 'text-[#111214] font-medium'
                          : 'hover:text-[#111214]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <a href="/docs" className="hover:text-[#111214] transition-colors whitespace-nowrap">
                  Docs &rarr;
                </a>
              </div>
            </div>
          </div>

          {/* Right Un-Boxed Single-Border Hardware Film Stage (no mat frame, no HUD bar, no peach pill) */}
          <div className="lg:col-span-6 relative">
            <div className="relative">
              <div className="absolute -inset-3 pointer-events-none z-0 opacity-60">
                <HeroThreeCanvas />
              </div>

              <div className="relative z-10 rounded-[10px] overflow-hidden border border-[rgba(17,18,20,0.12)] bg-[#090B0E] shadow-[0_14px_40px_-22px_rgba(17,18,20,0.28)]">
                <div className="relative aspect-[16/11] bg-[#090B0E] overflow-hidden">
                  <img
                    src="/hero-hardware.webp"
                    srcSet="/hero-hardware-640.webp 640w, /hero-hardware-800.webp 800w, /hero-hardware.webp 1280w"
                    sizes="(max-width: 1023px) calc(100vw - 40px), 620px"
                    alt="Real-world hardware workflow film demonstrating multi-silicon compilation, bsdiff4 delta OTA, and 294ms rollback"
                    width="1280"
                    height="880"
                    fetchPriority="high"
                    decoding="sync"
                    className={`w-full h-full object-cover block ${videoReady ? 'opacity-0' : 'opacity-100'}`}
                  />
                  {videoActivated && (
                    <video
                      ref={videoRef}
                      src="/hero-reel.mp4"
                      poster="/hero-hardware.webp"
                      width="1280"
                      height="880"
                      autoPlay
                      muted={muted}
                      loop
                      playsInline
                      preload="metadata"
                      onCanPlay={() => setVideoReady(true)}
                      onTimeUpdate={handleTimeUpdate}
                      aria-label="Real-world hardware workflow film demonstrating multi-silicon compilation, bsdiff4 delta OTA, and 294ms rollback"
                      className={`absolute inset-0 w-full h-full object-cover block transition-opacity duration-300 ${
                        videoReady ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  )}

                  {/* Minimal corner controls (replaces noisy HUD header & peach Voiceover Off pill) */}
                  <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={toggleAudio}
                      aria-label={muted ? 'Unmute brand voiceover' : 'Mute brand voiceover'}
                      className="seg-inline w-8 h-8 rounded-[6px] bg-[#111214]/75 hover:bg-[#111214] text-white border border-white/15 backdrop-blur-sm grid place-items-center cursor-pointer transition-colors"
                    >
                      {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={togglePlayback}
                      aria-label={playing ? 'Pause product film' : 'Play product film'}
                      className="seg-inline w-8 h-8 rounded-[6px] bg-[#111214]/75 hover:bg-[#111214] text-white border border-white/15 backdrop-blur-sm grid place-items-center cursor-pointer transition-colors"
                    >
                      {playing ? <Pause size={13} /> : <Play size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={openFullFilmModal}
                      aria-label="Expand full product film"
                      className="seg-inline h-8 px-2.5 rounded-[6px] bg-[#111214]/75 hover:bg-[#111214] text-white border border-white/15 backdrop-blur-sm font-mono-tech text-[10.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Maximize2 size={12} />
                      <span>Full film</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Clean underline 4-chapter strip directly beneath stage (no second bordered box) */}
              <div className="relative z-10 mt-3 flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5" role="tablist" aria-label="Product film chapters">
                  {VIDEO_CHAPTERS.map((ch) => {
                    const isActive = activeBeat === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => jumpChapter(ch)}
                        className={`seg-inline pb-1 font-mono-tech text-[11px] border-b transition-colors cursor-pointer whitespace-nowrap ${
                          isActive
                            ? 'text-[#111214] font-medium border-[#C2410C]'
                            : 'text-[#565A63] border-transparent hover:text-[#111214]'
                        }`}
                      >
                        <span className="text-[#565A63]/80 mr-1">{ch.num}</span>
                        {ch.label}
                      </button>
                    );
                  })}
                </div>
                <span className="hidden sm:inline font-mono-tech text-[10.5px] text-[#565A63]">
                  {edAlgo} · 40s
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bare-Typography Metric Proof Strip (Tailscale / Trigger.dev pattern — zero cards/pills) */}
        <div className="mt-14 md:mt-16 pt-8 border-t border-[rgba(17,18,20,0.09)] grid grid-cols-2 lg:grid-cols-4 gap-y-6 gap-x-8">
          {HERO_METRICS.map((m) => (
            <div key={m.label} className="space-y-1">
              <div className="font-display font-medium text-[clamp(1.65rem,2.4vw,2.15rem)] leading-none tracking-[-0.03em] text-[#111214] tabular-nums">
                {m.value}
              </div>
              <div className="text-[13px] text-[#4D515A] leading-snug">
                {m.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fullscreen Widescreen 3D Production Film Lightbox */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="mlopsde.me Brand Product Film"
          className="fixed inset-0 z-50 bg-[#111214]/82 backdrop-blur-md flex items-center justify-center p-4 md:p-8"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-[1040px] rounded-[10px] overflow-hidden bg-[#090B0E] border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-[#F5F4F0] border-b border-[rgba(17,18,20,0.09)] font-mono-tech text-xs text-[#111214]">
              <span className="font-medium">mlopsde.me — 40s Hardware Workflow Film (Audio Enabled)</span>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="seg-inline p-1.5 rounded-[6px] hover:bg-black/8 cursor-pointer"
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>
            <video
              src="/demo.mp4"
              width="1280"
              height="720"
              controls
              autoPlay
              loop
              playsInline
              className="w-full aspect-video bg-[#090B0E] block"
            />
          </div>
        </div>
      )}
    </section>
  );
}
