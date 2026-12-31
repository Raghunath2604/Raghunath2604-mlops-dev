import React, { useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useInViewOnce } from '../lib/useScrollMotion';

const SOLUTION_CARDS = [
  {
    title: 'Static Go Edge Agent',
    desc: 'A 4.5 MB CGO-free daemon for Linux ARM64/AMD64, macOS, and Windows with SQLite WAL offline buffering and zero Kubernetes overhead.',
    image: '/studio/card-gateway.webp',
    alt: 'CNC-machined charcoal anodized edge AI gateway enclosure isolated on white',
  },
  {
    title: 'Multi-Silicon Compiler',
    desc: 'One manifest targeting TensorRT, Hailo-8 HEF, Rockchip RK3588, OpenVINO IR, CoreML 8, and quantized GGUF + LoRA adapters.',
    image: '/studio/card-accelerator.webp',
    alt: 'Dark slate M.2 neural accelerator carrier board isolated on white',
  },
  {
    title: 'Atomic A/B Rollback',
    desc: 'Dual model slots with Ed25519 signature verification, driver ABI preflight gating, BSDIFF40 deltas, and automatic full-artifact fallback.',
    image: '/studio/card-dualslot.webp',
    alt: 'Dual-slot hot-swap aluminum compute blade chassis isolated on white',
  },
  {
    title: 'Drift & Active Learning',
    desc: 'Local watchdog tracks memory, thermals, and drift scores while syncing hard examples to S3/R2 ring buffers and read-only SQL Copilot.',
    image: '/studio/card-robotarm.webp',
    alt: 'Brushed silver and matte obsidian 6-axis industrial inspection robot arm on white',
  },
];

// 5 COMPLETELY DISTINCT physical board studio renders (zero reuse from #solutions!)
// Hover smoothly crossfades to real hardware/field deployment photography (Atomberg pattern)
const SILICON_TILES = [
  {
    id: 'jetson',
    title: 'NVIDIA Jetson Orin / NX',
    sub: 'TensorRT 10 · CUDA 12 · L4T ABI preflight gate',
    image: '/studio/boards/board-jetson.webp',
    hoverPhoto: '/devices/jetson-orin-nx.webp',
    compilerMatch: 'NVIDIA Jetson Orin',
    presetId: 'vision',
    wide: false,
  },
  {
    id: 'hailo',
    title: 'Raspberry Pi 5 + Hailo-8',
    sub: 'HailoRT Dataflow HEF INT8 · PCIe M.2 HAT stack',
    image: '/studio/boards/board-rpi5-hailo.webp',
    hoverPhoto: '/devices/rpi5.webp',
    compilerMatch: 'Hailo-8',
    presetId: 'vision',
    wide: false,
  },
  {
    id: 'rk3588',
    title: 'Rockchip RK3588 NPU',
    sub: 'RKNN-Toolkit2 · Tri-core 6 TOPS industrial SBC',
    image: '/studio/boards/board-rk3588.webp',
    hoverPhoto: '/rack-thermal-real.webp',
    compilerMatch: 'RK3588',
    presetId: 'vision',
    wide: false,
  },
  {
    id: 'openvino',
    title: 'Intel OpenVINO IPC',
    sub: 'Core / Xeon / Arc · Fanless PoE FP16 & INT8 IR',
    image: '/studio/boards/board-openvino-ipc.webp',
    hoverPhoto: '/factory-editorial-v6.webp',
    compilerMatch: 'OpenVINO',
    presetId: 'vision',
    wide: false,
  },
  {
    id: 'slm',
    title: 'Apple Silicon & Quantized Edge SLMs',
    sub: 'CoreML 8 .mlpackage · GGUF Q4_K_M + BSDIFF40 LoRA deltas',
    image: '/studio/boards/board-slm-cube.webp',
    hoverPhoto: '/field-compute-v6.webp',
    compilerMatch: 'CoreML',
    presetId: 'qwen',
    wide: true,
  },
];

export function RealHardwareFleet() {
  const solHeadRef = useRef(null);
  const solGridRef = useRef(null);
  const silHeadRef = useRef(null);
  const solHeadIn = useInViewOnce(solHeadRef);
  const solGridIn = useInViewOnce(solGridRef, { threshold: 0.08 });
  const silHeadIn = useInViewOnce(silHeadRef);

  const handleSelectTile = (tile) => {
    window.dispatchEvent(
      new CustomEvent('mlops:select-board', {
        detail: { presetId: tile.presetId, targetMatch: tile.compilerMatch },
      })
    );
    document.getElementById('compiler')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      {/* Full Stack of Solutions — 4 borderless white studio cards on exact Atomberg #232529 */}
      <section id="solutions" className="bg-[#232529] text-white pt-24 pb-20 md:pt-28 md:pb-24">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-14">
          <div ref={solHeadRef} className="text-center max-w-[780px] mx-auto">
            <h2 className="font-display font-bold text-[clamp(2.1rem,3.6vw,3rem)] leading-[1.14] tracking-[-0.025em] text-white">
              Our full stack of{' '}
              <span className={`amber-pill amber-pill-anim ${solHeadIn ? 'is-visible' : ''}`}>solutions</span>
            </h2>
          </div>

          <div ref={solGridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {SOLUTION_CARDS.map((card, idx) => (
              <article
                key={card.title}
                className={`studio-card flex flex-col justify-between p-6 sm:p-7 ${solGridIn ? 'v8-reveal-in' : 'v8-reveal-ready'}`}
                style={{ animationDelay: `${idx * 90}ms` }}
              >
                <div className="aspect-square w-full flex items-center justify-center mb-6 overflow-hidden">
                  <img
                    src={card.image}
                    alt={card.alt}
                    width="720"
                    height="720"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-contain transition-transform duration-500 hover:scale-105"
                  />
                </div>
                <div>
                  <h3 className="font-display font-bold text-[22px] leading-[1.22] tracking-[-0.02em] text-[#0D0F12]">
                    {card.title}
                  </h3>
                  <p className="text-[14.5px] leading-[1.5] text-[#4B505A] mt-3">
                    {card.desc}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Core Silicon Bento — 5 UNIQUE physical board renders + hover contextual photo reveal */}
      <section id="silicon" className="bg-[#232529] text-white pt-6 pb-24 md:pb-32">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-12">
          <div ref={silHeadRef} className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <h2 className="font-display font-bold text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.12] tracking-[-0.025em] text-white">
              Core <span className={`amber-pill amber-pill-anim ${silHeadIn ? 'is-visible' : ''}`}>silicon</span> targets
            </h2>
            <p className="text-[15px] text-[#FFF4F4]/70 max-w-[400px]">
              Hover or tap to preview real deployment hardware. Click any platform to inspect its compiler profile.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {SILICON_TILES.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => handleSelectTile(tile)}
                className={`group metal-tile relative text-left cursor-pointer border-0 p-7 sm:p-8 flex flex-col justify-end ${
                  tile.wide ? 'md:col-span-2 h-[310px] sm:h-[335px]' : 'h-[300px] sm:h-[325px]'
                }`}
              >
                {/* Contextual real hardware/field photograph revealed smoothly on hover */}
                <img
                  src={tile.hoverPhoto}
                  alt=""
                  aria-hidden="true"
                  width="900"
                  height="600"
                  loading="lazy"
                  decoding="async"
                  className="metal-tile-photo pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center"
                />

                {/* Distinct unbranded physical board studio render (zero reuse from #solutions!) */}
                <img
                  src={tile.image}
                  alt=""
                  aria-hidden="true"
                  width="800"
                  height="800"
                  loading="lazy"
                  decoding="async"
                  className={`metal-tile-board pointer-events-none select-none absolute object-contain ${
                    tile.wide
                      ? 'right-8 sm:right-16 top-1/2 -translate-y-1/2 h-[88%] w-auto'
                      : 'right-4 sm:right-7 -top-1 h-[84%] w-auto'
                  }`}
                  style={{ mixBlendMode: 'multiply' }}
                />

                {/* Atomberg-measured bottom dark scrim (rgba(0,0,0,0.18) -> rgba(20,16,16,0.88)) */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(0,0,0,0.06) 32%, rgba(20,16,16,0.68) 72%, rgba(20,16,16,0.92) 100%)',
                  }}
                />

                <div className="metal-tile-copy relative z-10 flex items-end justify-between gap-4">
                  <div>
                    <h3 className="font-display font-bold text-[clamp(1.4rem,2vw,1.8rem)] leading-tight tracking-[-0.02em] text-white">
                      {tile.title}
                    </h3>
                    <div className="metal-tile-sub text-[14px] text-[#E5E7EB] mt-1.5 font-medium">
                      {tile.sub}
                    </div>
                  </div>
                  <span className="shrink-0 w-10 h-10 rounded-full bg-white/15 group-hover:bg-[#FDB913] text-white group-hover:text-[#0D0F12] inline-flex items-center justify-center transition-colors">
                    <ArrowUpRight size={17} />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
