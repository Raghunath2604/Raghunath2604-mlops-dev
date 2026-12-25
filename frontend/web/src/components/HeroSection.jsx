import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Copy, Maximize2, Pause, Play, Terminal, Volume2, VolumeX, X } from 'lucide-react';
import { HeroThreeCanvas } from './HeroThreeCanvas';
import { PRODUCT_CONFIG } from '../lib/productConfig';

const VIDEO_CHAPTERS = [
  { id: 'compile', label: '01 Silicon Probe', time: 0.0, end: 9.95 },
  { id: 'delta', label: '02 Delta OTA', time: 10.0, end: 19.95 },
  { id: 'guard', label: '03 294ms Guard', time: 20.0, end: 29.95 },
  { id: 'copilot', label: '04 Fleet Sync', time: 30.0, end: 40.0 },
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

  const liveNodes = preview?.fleet_summary?.total_devices ?? preview?.devices?.length ?? 4;
  const edAlgo = preview?.signing_key?.algorithm || 'Ed25519';

  return (
    <section
      id="overview"
      ref={heroRef}
      className="band-stone relative pt-24 md:pt-28 pb-12 md:pb-16 overflow-hidden border-b border-black/8"
    >
      <div className="max-w-[1320px] w-full mx-auto px-5 md:px-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-12">
        {/* Left Calm Editorial Typography Column */}
        <div className="lg:col-span-6 space-y-6">
          <div className="kicker-index">
            {sessionUser
              ? `Client Workspace Active · ${sessionUser.email || sessionUser.name} (${String(sessionUser.tier || 'starter').toUpperCase()})`
              : '01 — Edge AI Control Plane'}
          </div>

          <h1 className="hero-h font-display font-bold text-[clamp(2.35rem,4vw,3.45rem)] leading-[1.07] tracking-[-0.02em] text-[#111214]">
            Compile once.{' '}
            <span className="block text-[#111214]">
              Never <span className="text-[#C2410C]">brick</span> the edge.
            </span>
          </h1>

          <p className="text-[16px] text-[#4D515A] max-w-[500px] leading-[1.6]">
            Deploy models once across NVIDIA Jetson, Hailo-8, Rockchip RK3588, OpenVINO, CoreML,
            and quantized <strong className="text-[#111214] font-semibold">GGUF + LoRA runtimes</strong>.
            Ship {PRODUCT_CONFIG.performance.deltaSavingsPct} smaller binary deltas with {PRODUCT_CONFIG.performance.rollbackSummary}.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {sessionUser ? (
              <>
                <a href="/dashboard" className="cta-primary">
                  <span>Open My Workspace</span>
                  <ArrowRight size={15} />
                </a>
                <a href="/dashboard?tab=settings" className="cta-ash">
                  API Keys &amp; Install Token
                </a>
              </>
            ) : (
              <>
                <a href="/pricing" className="cta-primary">
                  <span>Deploy first node</span>
                  <ArrowRight size={15} />
                </a>
                <a href="/#hardware" className="cta-ash">
                  Inspect real boards
                </a>
              </>
            )}
          </div>

          {/* Grounded Single-Line Installer Control (Linux / macOS / Windows) */}
          <div className="pt-2 space-y-2 w-full max-w-[540px] min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 font-mono-tech text-[11px] text-[#52565F] min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Terminal size={12} className="text-[#FF5A1F] shrink-0" />
                  <span className="leading-snug">
                    Go daemon ({PRODUCT_CONFIG.agent.compressedShort} / {PRODUCT_CONFIG.agent.uncompressedShort})
                  </span>
                </span>
                <span className="inline-flex rounded-md bg-black/5 p-0.5 text-[10px] shrink-0">
                  {[
                    { id: 'posix', label: 'Linux / macOS' },
                    { id: 'win', label: 'Windows' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setOsTab(p.id)}
                      className={`px-2 py-0.5 rounded cursor-pointer transition-colors whitespace-nowrap ${
                        osTab === p.id ? 'bg-white text-[#111214] font-semibold shadow-2xs' : 'text-[#52565F] hover:text-[#111214]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </span>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                {[
                  { id: 'standard', label: 'install' },
                  { id: 'dryrun', label: osTab === 'win' ? '-DryRun' : '--dry-run' },
                  { id: 'probe', label: osTab === 'win' ? '-ProbeOnly' : '--probe-only' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInstallMode(m.id)}
                    className={`cursor-pointer transition-colors whitespace-nowrap ${
                      installMode === m.id ? 'text-[#111214] underline underline-offset-4 font-semibold' : 'hover:text-[#111214]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 bg-white rounded-[10px] px-3.5 py-2.5 border border-black/10 shadow-[0_2px_10px_-6px_rgba(17,18,20,0.12)] min-w-0">
              <code className="font-mono-tech text-[11.5px] sm:text-[12px] text-[#111214] overflow-x-auto whitespace-nowrap min-w-0 flex-1 pb-0.5">
                {activeCommand}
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
        </div>

        {/* Right Architectural 3D Product Film Showcase framed by GLSL Scroll Shader */}
        <div className="lg:col-span-6 relative overflow-visible">
          <div className="relative p-1.5 md:p-2.5 refero-frame bg-[#EAE8E3]/55">
            {/* Ambient WebGL Scroll Shader perimeter visibly orbiting the film stage */}
            <div className="absolute inset-0 sm:-inset-3 md:-inset-5 pointer-events-none z-0">
              <HeroThreeCanvas />
            </div>

            <div className="relative z-10 overflow-hidden bg-[#090B0E] border border-black/20 shadow-[0_30px_70px_-34px_rgba(17,18,20,0.42)]">
              <div className="px-3.5 py-1.5 bg-[#0F1116] border-b border-white/10 flex items-center justify-between font-mono-tech text-[10px] tracking-[0.08em] uppercase text-white/65">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F]" />
                  <span>REEL 01 · PBR 3D FILM (40s)</span>
                </span>
                <span className="text-white/70">{edAlgo} · 24FPS</span>
              </div>

              <div className="relative aspect-[16/11] bg-[#090B0E] overflow-hidden flex items-center justify-center">
                <div className="relative z-10 w-full h-full">
                  <img
                    src="/hero-hardware.webp"
                    srcSet="/hero-hardware-640.webp 640w, /hero-hardware-800.webp 800w, /hero-hardware.webp 1280w"
                    sizes="(max-width: 1023px) calc(100vw - 40px), 640px"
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
                </div>
              </div>

              {/* Interactive 3D Chapter Scrubber & Controls Strip */}
              <div className="bg-[#FAF9F6] border-t border-black/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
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

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="hidden xl:flex items-center gap-1.5 font-mono-tech text-[10px] text-[#52565F] pr-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#135D33]" />
                  <span>{liveNodes} nodes</span>
                </div>
                <button
                  type="button"
                  onClick={toggleAudio}
                  aria-label={muted ? 'Unmute brand voiceover' : 'Mute brand voiceover'}
                  className={`h-7 px-2.5 rounded-md border font-mono-tech text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    muted
                      ? 'bg-[#FFF4EE] hover:bg-[#FF5A1F] border-[#FF5A1F]/45 text-[#C2410C] hover:text-white'
                      : 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                  }`}
                >
                  {muted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                  <span className="hidden sm:inline">{muted ? 'Voiceover Off' : 'Audio On'}</span>
                </button>
                <button
                  type="button"
                  onClick={togglePlayback}
                  aria-label={playing ? 'Pause product film' : 'Play product film'}
                  className="w-7 h-7 rounded-md bg-white hover:bg-[#EAE8E3] border border-black/10 text-[#111214] grid place-items-center cursor-pointer transition-colors"
                >
                  {playing ? <Pause size={12} /> : <Play size={12} />}
                </button>
                <button
                  type="button"
                  onClick={openFullFilmModal}
                  aria-label="Expand full product film"
                  className="h-7 px-2 rounded-md bg-white hover:bg-[#EAE8E3] border border-black/10 text-[#111214] font-mono-tech text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Maximize2 size={11} /> Full Film
                </button>
              </div>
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
          aria-label="mlopsde.me Brand Product Film"
          className="fixed inset-0 z-50 bg-[#111214]/82 backdrop-blur-md flex items-center justify-center p-4 md:p-8"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-[1040px] rounded-2xl overflow-hidden bg-[#090B0E] border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-[#FAF9F6] border-b border-black/10 font-mono-tech text-xs text-[#111214]">
              <span className="font-semibold">mlopsde.me — 40s 3D Brand Product Film (Audio Enabled)</span>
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
