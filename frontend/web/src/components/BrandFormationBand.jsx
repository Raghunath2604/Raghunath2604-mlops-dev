import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { useReducedMotion } from '../lib/useScrollMotion';

/**
 * Cinema brand-signature band playing the flock-to-swift formation film (0.0 -> 4.05s)
 * paired with our active live wordmark `mlopsde.me` (planned 2028 move to mlopsdev.com).
 */
export function BrandFormationBand() {
  const sectionRef = useRef(null);
  const videoRef = useRef(null);
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState(reduced ? 'settled' : 'waiting'); // waiting | playing | settled
  const [playCount, setPlayCount] = useState(0);

  // Trigger smooth one-shot formation play as soon as the band scrolls into view
  useEffect(() => {
    if (reduced) {
      setPhase('settled');
      return undefined;
    }
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver !== 'function') return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          setPhase('playing');
          setPlayCount((c) => c + 1);
        }
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  useEffect(() => {
    if (phase !== 'playing' || reduced) return undefined;
    const v = videoRef.current;
    if (!v) return undefined;
    v.currentTime = 0;
    v.muted = true;
    const p = v.play();
    if (p && typeof p.catch === 'function') p.catch(() => setPhase('settled'));
    return undefined;
  }, [phase, playCount, reduced]);

  const handleReplay = () => {
    if (reduced) return;
    setPhase('playing');
    setPlayCount((c) => c + 1);
  };

  const settled = phase === 'settled' || reduced;

  return (
    <section
      ref={sectionRef}
      id="brand-formation"
      aria-label="mlopsde.me brand logo formation"
      className="relative bg-[#0F1015] text-[#F4F2EC] h-[440px] sm:h-[520px] md:h-[560px] w-full overflow-hidden flex items-center justify-center"
    >
      {/* Trimmed flock-to-swift formation video (exact #0F1015 background, seamless edges) */}
      <img
        src="/videos/logo-formation-poster.webp?v=1"
        alt="Coral-vermilion swift logo mark on obsidian charcoal"
        width="1280"
        height="720"
        loading="lazy"
        decoding="async"
        className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
          settled ? 'opacity-0' : 'opacity-100'
        }`}
      />
      {!reduced && (
        <video
          ref={videoRef}
          src="/videos/logo-formation.mp4?v=1"
          poster="/videos/logo-formation-poster.webp?v=1"
          width="1280"
          height="720"
          muted
          playsInline
          preload="metadata"
          disablePictureInPicture
          onEnded={() => setPhase('settled')}
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
            settled ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        />
      )}

      {/* Settled brand reveal: exact swift mark + active live domain `mlopsde.me` + tagline */}
      <div
        className={`relative z-10 px-6 flex flex-col items-center text-center gap-5 transition-all duration-700 ease-out ${
          settled ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-95 pointer-events-none'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
          <BrandMark size={64} boxed={false} />
          <span className="font-display font-bold text-[clamp(2.35rem,5.2vw,4.25rem)] leading-none tracking-[-0.035em] text-[#F4F2EC]">
            mlopsde.me
          </span>
        </div>
        <p className="font-display text-[17px] sm:text-[20px] font-normal tracking-[-0.01em] text-[#F4F2EC]/80">
          Where models meet reality.
        </p>
      </div>

      {/* Subtle replay control in bottom-right */}
      {!reduced && (
        <button
          type="button"
          onClick={handleReplay}
          aria-label="Replay logo formation animation"
          className="seg-inline absolute bottom-5 right-5 z-20 inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#0F1015]/80 hover:border-[#FD562A] hover:text-[#FD562A] text-[#F4F2EC]/80 px-3.5 h-9 font-mono-tech text-[11px] uppercase tracking-[0.06em] cursor-pointer transition-colors"
        >
          <RotateCcw size={12} />
          <span>Replay</span>
        </button>
      )}
    </section>
  );
}
