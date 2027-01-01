import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useReducedMotion } from '../lib/useScrollMotion';

const CHAPTER_DURATION_MS = 6500;

const CHAPTERS = [
  {
    id: 'compile',
    tab: 'Compile.',
    heading: 'One manifest. Six silicon targets.',
    caption: 'A single 4.5 MB static Go daemon targets TensorRT, Hailo-8 HEF, Rockchip RK3588, OpenVINO, CoreML, and quantized GGUF + LoRA.',
    src: '/videos/ch1-compile.mp4?v=2',
    poster: '/videos/ch1-compile-poster.webp?v=2',
    alt: 'Macro cinematography of a CNC anodized edge AI compute chassis',
  },
  {
    id: 'delta',
    tab: 'Delta.',
    heading: 'Signed binary deltas over flaky links.',
    caption: 'Ship Ed25519-signed BSDIFF40 deltas (99.77% smaller on uncompressed host ONNX weights; 7.32% on zip .pt) with automatic full-artifact fallback.',
    src: '/videos/ch2-delta.mp4?v=2',
    poster: '/videos/ch2-delta-poster.webp?v=2',
    alt: 'Automated SMT optical inspection gantry over dark PCB',
  },
  {
    id: 'rollback',
    tab: 'Rollback.',
    heading: 'Zero-brick local A/B recovery.',
    caption: 'Driver ABI preflight blocks bad rollouts pre-download. If warmup or drift checks trip, the watchdog reverts slots locally offline.',
    src: '/videos/ch3-rollback.mp4?v=2',
    poster: '/videos/ch3-rollback-poster.webp?v=2',
    alt: 'Dual side-by-side hot-swap field compute blades inside anodized enclosure',
  },
  {
    id: 'sync',
    tab: 'Sync.',
    heading: 'Built for offline factories and fleets.',
    caption: '500 MB SQLite WAL ring buffers capture hard examples through WAN outages and sync cleanly to your S3 or R2 bucket.',
    src: '/videos/ch4-sync.mp4?v=2',
    poster: '/videos/ch4-sync-poster.webp?v=2',
    alt: 'Industrial PCB optical vision gantry camera line in studio lighting',
  },
];

export function PromoReelBand() {
  const videoRefs = useRef([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const reducedMotion = useReducedMotion();

  const chapter = CHAPTERS[activeIdx];
  const shouldPlay = !userPaused && !reducedMotion;

  // Keep ALL 4 <video> elements mounted and crossfade opacity (fixes Atomberg's grey flash & ERR_ABORTED!)
  useEffect(() => {
    videoRefs.current.forEach((v, idx) => {
      if (!v) return;
      if (idx === activeIdx && shouldPlay) {
        v.muted = true;
        const p = v.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } else {
        v.pause();
      }
    });
  }, [shouldPlay, activeIdx]);

  useEffect(() => {
    if (!shouldPlay) return undefined;
    const start = performance.now();
    let rafId = 0;
    const tick = (now) => {
      const pct = Math.min(1, (now - start) / CHAPTER_DURATION_MS);
      setProgress(pct);
      if (pct >= 1) {
        setProgress(0);
        setActiveIdx((i) => (i + 1) % CHAPTERS.length);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [shouldPlay, activeIdx]);

  return (
    <section
      id="film"
      aria-label="Four-stage edge lifecycle film"
      className="relative bg-[#0A0D12] text-white h-[600px] sm:h-[660px] lg:h-[730px] w-full overflow-hidden"
    >
      {/* All 4 chapter videos stay mounted for instant, zero-flash opacity crossfade */}
      {CHAPTERS.map((ch, idx) => {
        const isActive = idx === activeIdx;
        return (
          <div
            key={ch.id}
            className="absolute inset-0 transition-opacity duration-500 ease-out"
            style={{ opacity: isActive ? 1 : 0, pointerEvents: isActive ? 'auto' : 'none' }}
            aria-hidden={!isActive}
          >
            <img
              src={ch.poster}
              alt={isActive ? ch.alt : ''}
              width="1280"
              height="540"
              loading={idx === 0 ? 'eager' : 'lazy'}
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            {!reducedMotion && (
              <video
                ref={(el) => { videoRefs.current[idx] = el; }}
                src={ch.src}
                poster={ch.poster}
                width="1280"
                height="540"
                loop
                muted
                playsInline
                preload={idx === 0 ? 'auto' : 'metadata'}
                disablePictureInPicture
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
            )}
          </div>
        );
      })}

      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(13,15,18,0.82) 0%, rgba(13,15,18,0.26) 40%, rgba(13,15,18,0.44) 64%, rgba(13,15,18,0.88) 100%)',
        }}
      />

      <div className="relative z-10 max-w-[1320px] mx-auto h-full px-5 sm:px-8 pt-24 sm:pt-28 pb-12 sm:pb-16 flex flex-col justify-between">
        <div role="tablist" aria-label="Edge lifecycle chapters" className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-5">
          {CHAPTERS.map((ch, idx) => {
            const isActive = idx === activeIdx;
            const fillPct = isActive ? (shouldPlay ? progress * 100 : 100) : 0;
            return (
              <button
                key={ch.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => { setActiveIdx(idx); setProgress(0); }}
                className="group text-left cursor-pointer bg-transparent border-0 p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD562A] active:scale-[0.98] transition-transform"
              >
                <span
                  className={`block font-display font-bold text-[clamp(1.5rem,2.3vw,2.05rem)] leading-tight tracking-[-0.025em] pb-2.5 transition-colors ${
                    isActive ? 'text-[#FD562A]' : 'text-white/55 group-hover:text-white'
                  }`}
                >
                  {ch.tab}
                </span>
                <div className="w-full h-[2px] bg-white/20 overflow-hidden rounded-full">
                  <div className="h-full bg-[#FD562A] origin-left" style={{ width: `${fillPct}%` }} />
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-[620px] space-y-3">
            <h2 className="font-display font-bold text-[clamp(1.9rem,3.3vw,2.85rem)] leading-[1.08] tracking-[-0.025em] text-white">
              {chapter.heading}
            </h2>
            <p className="text-[16.5px] sm:text-[19px] font-light leading-[1.48] text-white/90 max-w-[560px]">
              {chapter.caption}
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <a href="/demo" className="arrow-link text-white hover:text-[#FD562A]">
              <span>Watch 40s film</span>
              <span className="arrow-line" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() => setUserPaused((p) => !p)}
              aria-label={userPaused ? 'Play lifecycle film' : 'Pause lifecycle film'}
              aria-pressed={userPaused}
              className="seg-inline w-10 h-10 rounded-full border border-white/35 text-white hover:border-[#FD562A] hover:text-[#FD562A] inline-flex items-center justify-center cursor-pointer transition-all active:scale-90"
            >
              {userPaused || reducedMotion ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
