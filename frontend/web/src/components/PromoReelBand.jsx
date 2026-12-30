import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

const CHAPTER_DURATION_MS = 6500;

const CHAPTERS = [
  {
    id: 'compile',
    num: '01',
    tab: 'Compile.',
    heading: 'One static binary across six silicon targets.',
    caption: 'A single ~4.5 MB CGO-free Go daemon compiles and verifies TensorRT, Hailo HEF, RKNN, OpenVINO, CoreML, and GGUF artifacts.',
    src: '/videos/ch1-compile.mp4?v=2',
    poster: '/videos/ch1-compile-poster.webp?v=2',
    alt: 'Low-key macro cinematography of a matte-black CNC anodized edge AI chassis with braided coax connectors',
    meta: '4.5 MB .TGZ · BOOT 38MS · ZERO KUBERNETES',
  },
  {
    id: 'delta',
    num: '02',
    tab: 'Delta.',
    heading: 'Smaller Ed25519-signed BSDIFF40 OTA updates.',
    caption: 'Ship signed BSDIFF40 binary deltas (99.77% smaller on uncompressed host ONNX weights; 7.32% on zip .pt) with automatic full-artifact fallback.',
    src: '/videos/ch2-delta.mp4?v=2',
    poster: '/videos/ch2-delta-poster.webp?v=2',
    alt: 'Macro cinematography of an automated SMT optical inspection gantry with white coaxial ring light over a dark PCB',
    meta: 'BSDIFF4 · SHA-256 · ED25519 MANIFEST',
  },
  {
    id: 'rollback',
    num: '03',
    tab: 'Rollback.',
    heading: 'Atomic local A/B recovery with zero cloud.',
    caption: 'When drift, unified RAM, or die temperature breaches threshold, the local watchdog atomically reverts slots offline (field-board CSVs pending).',
    src: '/videos/ch3-rollback.mp4?v=2',
    poster: '/videos/ch3-rollback-poster.webp?v=2',
    alt: 'Open matte-black CNC field compute enclosure with dual side-by-side hot-swap blade modules and emerald status LED',
    meta: 'TARGET <300MS · ATOMIC A/B · NO BRICK',
  },
  {
    id: 'sync',
    num: '04',
    tab: 'Sync.',
    heading: 'Reliable telemetry from factory line to field.',
    caption: '500 MB SQLite WAL ring buffers deduplicate hard examples offline and sync cleanly to your S3 bucket or control plane.',
    src: '/videos/ch4-sync.mp4?v=2',
    poster: '/videos/ch4-sync-poster.webp?v=2',
    alt: 'Tracking shot of an industrial factory PCB optical vision gantry camera line in low-key lighting',
    meta: '500 MB WAL · APPEND-ONLY SHA-256 AUDIT',
  },
];

export function PromoReelBand() {
  const sectionRef = useRef(null);
  const videoRef = useRef(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [hasApproached, setHasApproached] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [progress, setProgress] = useState(0);

  const chapter = CHAPTERS[activeIdx];
  const shouldPlay = hasApproached && isVisible && !userPaused && !reducedMotion;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Lazy-attach video near viewport & pause cleanly offscreen (Atomberg behavior without LCP penalty)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver !== 'function') {
      setHasApproached(true);
      setIsVisible(true);
      return undefined;
    }
    const approachIo = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setHasApproached(true);
          approachIo.disconnect();
        }
      },
      { rootMargin: '320px 0px' }
    );
    const visIo = new IntersectionObserver(
      (entries) => {
        setIsVisible(entries.some((e) => e.isIntersecting));
      },
      { threshold: 0.18 }
    );
    approachIo.observe(el);
    visIo.observe(el);
    return () => {
      approachIo.disconnect();
      visIo.disconnect();
    };
  }, []);

  // Play / pause synced to visibility & user control
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !hasApproached) return;
    if (shouldPlay) {
      v.muted = true;
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } else {
      v.pause();
    }
  }, [shouldPlay, hasApproached, activeIdx]);

  // Smooth progress fill & auto-advance every 6.5s when playing
  useEffect(() => {
    if (!shouldPlay) return undefined;
    const start = performance.now();
    let rafId = 0;
    const tick = (now) => {
      const elapsed = now - start;
      const pct = Math.min(1, elapsed / CHAPTER_DURATION_MS);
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

  const handleSelect = (idx) => {
    setActiveIdx(idx);
    setProgress(0);
  };

  return (
    <section
      ref={sectionRef}
      id="film"
      aria-label="Product Promo Film"
      className="relative bg-[#0D0F12] text-[#F1EFE8] h-[540px] sm:h-[600px] lg:h-[680px] w-full overflow-hidden border-b border-white/10"
    >
      {/* Background color-graded ambient chapter loop (poster renders immediately, MP4 lazy-loads near viewport) */}
      <img
        src={chapter.poster}
        alt={chapter.alt}
        width="1280"
        height="540"
        loading="lazy"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
      {hasApproached && !reducedMotion && (
        <video
          key={chapter.id}
          ref={videoRef}
          src={chapter.src}
          poster={chapter.poster}
          width="1280"
          height="540"
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          controlsList="nodownload noplaybackrate"
          disablePictureInPicture
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
        />
      )}

      {/* Editorial scrim guaranteeing crisp AA contrast over 3D mechanical footage (stronger on narrow mobile crop) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[#0A0C0F]/38 sm:bg-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(10,12,15,0.82) 0%, rgba(10,12,15,0.34) 38%, rgba(10,12,15,0.44) 62%, rgba(10,12,15,0.92) 100%)',
        }}
      />

      {/* Atomberg-inspired top chapter tracks + bottom editorial lockup */}
      <div className="relative z-10 max-w-[1360px] mx-auto h-full px-5 sm:px-8 md:px-10 py-10 sm:py-12 lg:py-14 flex flex-col justify-between">
        {/* Top 4 interactive chapters with thin 1px hairline progress fills */}
        <div
          role="tablist"
          aria-label="Promo reel chapters"
          className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-4"
        >
          {CHAPTERS.map((ch, idx) => {
            const isActive = idx === activeIdx;
            const fillPct = isActive ? (shouldPlay ? progress * 100 : 100) : 0;
            return (
              <button
                key={ch.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelect(idx)}
                className="group text-left cursor-pointer bg-transparent border-0 p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F1EFE8]"
              >
                <div className="flex items-baseline justify-between gap-2 pb-2.5">
                  <span
                    className={`font-normal text-[clamp(1.25rem,2.1vw,1.9rem)] leading-none tracking-[-0.025em] transition-colors ${
                      isActive ? 'text-[#F1EFE8]' : 'text-[#F1EFE8]/72 group-hover:text-[#F1EFE8]'
                    }`}
                  >
                    {ch.tab}
                  </span>
                  <span
                    className={`font-mono-tech text-[10.5px] tracking-[0.08em] ${
                      isActive ? 'text-[#F1EFE8]' : 'text-[#F1EFE8]/72'
                    }`}
                  >
                    {ch.num}
                  </span>
                </div>
                <div className="w-full h-px bg-[#F1EFE8]/24 relative overflow-hidden">
                  <div
                    className="h-full bg-[#F1EFE8] origin-left"
                    style={{ width: `${fillPct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom editorial headline + Newsreader caption + controls */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-[650px] space-y-3">
            <div className="font-mono-tech text-[10.5px] uppercase tracking-[0.14em] text-[#C9CDD4]">
              ■ {chapter.meta}
            </div>
            <h2 className="font-normal text-[clamp(1.65rem,3vw,2.6rem)] leading-[1.08] tracking-[-0.028em] text-[#F1EFE8]">
              {chapter.heading}
            </h2>
            <p className="font-serif-editorial text-[15.5px] sm:text-[16.5px] leading-[1.52] text-[#D1D5DB] max-w-[560px]">
              {chapter.caption}
            </p>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <a href="/demo" className="arrow-link text-[#F1EFE8]">
              <span>Full 40s film</span>
              <span className="arrow-line" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() => setUserPaused((p) => !p)}
              aria-label={userPaused ? 'Play promo reel' : 'Pause promo reel'}
              aria-pressed={userPaused}
              className="seg-inline w-10 h-10 inline-flex items-center justify-center rounded-[2px] border border-[#F1EFE8]/35 text-[#F1EFE8] hover:border-[#F1EFE8] hover:bg-[#F1EFE8]/10 transition-colors cursor-pointer"
            >
              {userPaused || reducedMotion ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
