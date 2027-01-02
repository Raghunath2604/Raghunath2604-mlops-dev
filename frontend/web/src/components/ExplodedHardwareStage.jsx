import React, { useRef, useState } from 'react';
import { useInViewOnce, useReducedMotion, useSectionScrollProgress } from '../lib/useScrollMotion';

const LAYERS = [
  {
    id: 'lid',
    index: '01',
    title: 'Sealed Thermal Chassis',
    spec: 'IP65-class fanless enclosure · field ready',
    desc: 'Designed for dusty factory gantries, UAV payloads, and enclosed retail ceilings with zero moving fans to stall or fail.',
    bandTopPct: 14,
  },
  {
    id: 'thermal',
    index: '02',
    title: 'Thermal & Memory Guardrail',
    spec: 'Batch=1 throttling · OOM watchdog',
    desc: 'Local daemon monitors GPU/NPU temperature and cgroup memory pressure, stepping down batch size before thermal trips halt inference.',
    bandTopPct: 37,
  },
  {
    id: 'pcb',
    index: '03',
    title: 'Dual-Slot AI Silicon & ABI Gate',
    spec: 'Ed25519 · BSDIFF40 · L4T / Hailo / RKNN',
    desc: 'Preflight blocks mismatched CUDA, HailoRT, or RKNN driver ABIs before downloading a byte. Atomic A/B slots revert offline (<300ms target).',
    bandTopPct: 60,
  },
  {
    id: 'base',
    index: '04',
    title: 'Static Go Agent Baseplate',
    spec: '4.5 MB · Apache 2.0 · SQLite WAL',
    desc: 'CGO-free daemon buffers 500 MB of hard-example telemetry through WAN outages and syncs cleanly to your S3 or Cloudflare R2 bucket.',
    bandTopPct: 81,
  },
];

export function ExplodedHardwareStage() {
  const trackRef = useRef(null);
  const headRef = useRef(null);
  const reduced = useReducedMotion();
  const inView = useInViewOnce(headRef);
  const progress = useSectionScrollProgress(trackRef);
  const [manualIdx, setManualIdx] = useState(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  // Active layer automatically advances through 0..3 as user scrolls down the sticky track
  const scrollIdx = Math.min(LAYERS.length - 1, Math.floor(progress * LAYERS.length));
  const activeIdx = manualIdx !== null ? manualIdx : scrollIdx;
  const activeLayer = LAYERS[activeIdx];

  // Smooth 3D camera dolly choreography synchronized to scroll progress
  const camRx = reduced ? 0 : (1 - progress * 2) * 8 + tilt.rx;
  const camRy = reduced ? 0 : (progress - 0.5) * 14 + tilt.ry;
  const camScale = reduced ? 1 : 0.92 + Math.sin(progress * Math.PI) * 0.1 + 0.03 * progress;
  const camTy = reduced ? 0 : (0.5 - progress) * 28;

  const handleMouseMove = (e) => {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -ny * 7, ry: nx * 9 });
  };

  const handleMouseLeave = () => setTilt({ rx: 0, ry: 0 });

  return (
    <section
      ref={trackRef}
      id="hardware-stack"
      aria-label="Interactive 3D product hardware showcase"
      className="relative bg-white text-[#0D0F12] md:h-[185vh] border-t border-[#E2E6EC]"
    >
      <div className="md:sticky md:top-[72px] md:min-h-[calc(100vh-72px)] flex items-center py-16 md:py-10">
        <div className="max-w-[1320px] w-full mx-auto px-5 sm:px-8 space-y-10 md:space-y-8">
          <div ref={headRef} className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2.5 max-w-[680px]">
              <div className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#646E7E]">
                Scroll to explore · Product showcase
              </div>
              <h2 className="font-display font-bold text-[clamp(2rem,3.4vw,2.9rem)] leading-[1.1] tracking-[-0.028em] text-[#0D0F12]">
                Engineered <span className={`brand-pill brand-pill-anim ${inView ? 'is-visible' : ''}`}>inside and out.</span>
              </h2>
            </div>
            <div className="hidden md:flex items-center gap-3 font-mono-tech text-[11.5px] text-[#475060]">
              <span>LAYER {activeLayer.index} / 04</span>
              <span className="w-24 h-[2px] bg-[#E2E6EC] rounded-full overflow-hidden">
                <span
                  className="block h-full bg-[#FD562A] origin-left transition-transform duration-150"
                  style={{ transform: `scaleX(${Math.max(0.18, progress)})` }}
                />
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left: 3D scroll-driven exploded hardware render on seamless pure #FFFFFF */}
            <div
              className="lg:col-span-7 hw-3d-stage relative select-none cursor-grab active:cursor-grabbing"
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
            >
              <div
                className="hw-3d-object relative w-full aspect-[16/9] flex items-center justify-center"
                style={{
                  transform: `translate3d(0, ${camTy.toFixed(1)}px, 0) rotateX(${camRx.toFixed(2)}deg) rotateY(${camRy.toFixed(2)}deg) scale(${camScale.toFixed(3)})`,
                }}
              >
                <img
                  src="/studio/exploded/stack-full.webp"
                  alt="Exploded 3D view of an edge AI compute module showing CNC anodized aluminum lid, copper heat-pipe heatsink, matte-black silicon AI PCB, and obsidian baseplate"
                  width="1280"
                  height="720"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-contain pointer-events-none"
                  style={{ mixBlendMode: 'multiply' }}
                />

                {/* Precision vermilion laser callout pin tracking active hardware layer */}
                <div
                  aria-hidden="true"
                  className="hidden sm:flex items-center gap-2 pointer-events-none absolute right-[8%] transition-all duration-200 ease-out"
                  style={{ top: `${activeLayer.bandTopPct}%`, transform: 'translateY(-50%)' }}
                >
                  <span className="relative flex h-3.5 w-3.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FD562A] opacity-70" />
                    <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-[#FD562A] border-2 border-[#0D0F12]" />
                  </span>
                  <span className="w-12 h-[1.5px] bg-[#0D0F12]/70" />
                  <span className="bg-[#0F141E] text-white font-mono-tech text-[10.5px] tracking-[0.06em] px-2.5 py-1 rounded-full whitespace-nowrap shadow-md">
                    {activeLayer.index} · {activeLayer.id.toUpperCase()}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Synchronized 4-part interactive hardware showcase */}
            <div className="lg:col-span-5 space-y-1.5" role="tablist" aria-label="Product hardware components">
              {LAYERS.map((layer, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setManualIdx(idx)}
                    onMouseEnter={() => setManualIdx(idx)}
                    onMouseLeave={() => setManualIdx(null)}
                    className={`w-full text-left pl-6 pr-4 py-4 border-l-[3px] transition-all duration-300 cursor-pointer bg-transparent active:scale-[0.99] ${
                      isActive
                        ? 'border-[#FD562A] bg-[#F6F7F9]'
                        : 'border-[#E2E6EC] hover:border-[#9AA4B2]'
                    }`}
                  >
                    <div className="flex items-baseline gap-3">
                      <span className={`font-mono-tech text-[12px] font-semibold ${isActive ? 'text-[#D93D16]' : 'text-[#646E7E]'}`}>
                        {layer.index}
                      </span>
                      <span className={`font-display text-[19px] font-bold tracking-[-0.02em] ${isActive ? 'text-[#0D0F12]' : 'text-[#646E7E]'}`}>
                        {layer.title}
                      </span>
                    </div>
                    <div className={`overflow-hidden transition-all duration-300 ${isActive ? 'max-h-36 opacity-100 mt-2 pl-7' : 'max-h-0 opacity-0'}`}>
                      <div className="font-mono-tech text-[11px] text-[#D93D16] uppercase tracking-[0.06em] mb-1.5 font-semibold">
                        {layer.spec}
                      </div>
                      <p className="text-[14.5px] leading-[1.55] text-[#475060]">
                        {layer.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
