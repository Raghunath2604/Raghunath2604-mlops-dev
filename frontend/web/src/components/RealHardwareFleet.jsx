import React from 'react';
import { ArrowUpRight } from 'lucide-react';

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

const SILICON_TILES = [
  {
    id: 'jetson',
    title: 'NVIDIA Jetson Orin / NX',
    sub: 'TensorRT 10 · CUDA 12 · L4T ABI gate',
    image: '/studio/cutaway-module.webp',
    compilerMatch: 'NVIDIA Jetson Orin',
    presetId: 'vision',
    wide: false,
  },
  {
    id: 'hailo',
    title: 'Raspberry Pi 5 + Hailo-8',
    sub: 'HailoRT Dataflow HEF INT8',
    image: '/studio/card-accelerator.webp',
    compilerMatch: 'Hailo-8',
    presetId: 'vision',
    wide: false,
  },
  {
    id: 'rk3588',
    title: 'Rockchip RK3588 NPU',
    sub: 'RKNN-Toolkit2 · Tri-core 6 TOPS',
    image: '/studio/card-gateway.webp',
    compilerMatch: 'RK3588',
    presetId: 'vision',
    wide: false,
  },
  {
    id: 'openvino',
    title: 'Intel OpenVINO IPC',
    sub: 'Core / Xeon / Arc · FP16 & INT8 IR',
    image: '/studio/card-dualslot.webp',
    compilerMatch: 'OpenVINO',
    presetId: 'vision',
    wide: false,
  },
  {
    id: 'slm',
    title: 'Apple Silicon & Quantized Edge SLMs',
    sub: 'CoreML 8 .mlpackage · GGUF Q4_K_M + BSDIFF40 LoRA deltas',
    image: '/studio/card-robotarm.webp',
    compilerMatch: 'CoreML',
    presetId: 'qwen',
    wide: true,
  },
];

export function RealHardwareFleet() {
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
      {/* Full Stack of Solutions — Atomberg signature 4 borderless white cards on #1F2227 */}
      <section id="solutions" className="bg-[#1F2227] text-white pt-24 pb-20 md:pt-28 md:pb-24">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-14">
          <div className="text-center max-w-[780px] mx-auto">
            <h2 className="font-bold text-[clamp(2.1rem,3.6vw,3rem)] leading-[1.14] tracking-[-0.025em] text-white">
              Our full stack of <span className="amber-pill">solutions</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {SOLUTION_CARDS.map((card) => (
              <article key={card.title} className="studio-card flex flex-col justify-between p-6 sm:p-7">
                <div className="aspect-square w-full flex items-center justify-center mb-6 overflow-hidden">
                  <img
                    src={card.image}
                    alt={card.alt}
                    width="720"
                    height="720"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <h3 className="font-bold text-[21px] leading-[1.22] tracking-[-0.02em] text-[#0D0F12]">
                    {card.title}
                  </h3>
                  <p className="text-[14.5px] leading-[1.48] text-[#4B505A] mt-3">
                    {card.desc}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Core Silicon Bento — Continuous #1F2227 band with 24px brushed-metal gradient tiles */}
      <section id="silicon" className="bg-[#1F2227] text-white pt-8 pb-24 md:pb-32">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <h2 className="font-bold text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.12] tracking-[-0.025em] text-white">
              Core <span className="amber-pill">silicon</span> targets
            </h2>
            <p className="text-[15px] text-[#B8BEC8] max-w-[380px]">
              Select any hardware platform to inspect its compiler target profile below.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {SILICON_TILES.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => handleSelectTile(tile)}
                className={`group metal-tile relative text-left cursor-pointer border-0 p-7 sm:p-8 flex flex-col justify-end ${
                  tile.wide ? 'md:col-span-2 h-[300px] sm:h-[320px]' : 'h-[290px] sm:h-[310px]'
                }`}
              >
                {/* Cohesive studio hardware cutout blended smoothly onto brushed-silver studio gradient */}
                <img
                  src={tile.image}
                  alt=""
                  aria-hidden="true"
                  width="720"
                  height="720"
                  loading="lazy"
                  decoding="async"
                  className={`pointer-events-none select-none absolute object-contain transition-transform duration-500 group-hover:scale-105 ${
                    tile.wide
                      ? 'right-6 sm:right-14 top-1/2 -translate-y-1/2 h-[92%] w-auto'
                      : tile.id === 'jetson'
                        ? 'right-3 sm:right-5 -top-3 h-[78%] w-auto'
                        : 'right-4 sm:right-6 top-2 h-[80%] w-auto'
                  }`}
                  style={{ mixBlendMode: 'multiply' }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(14,16,20,0) 40%, rgba(14,16,20,0.68) 76%, rgba(14,16,20,0.94) 100%)',
                  }}
                />
                <div className="relative z-10 flex items-end justify-between gap-4">
                  <div>
                    <h3 className="font-bold text-[clamp(1.35rem,2vw,1.75rem)] leading-tight tracking-[-0.02em] text-white">
                      {tile.title}
                    </h3>
                    <div className="text-[13.5px] text-[#C9CDD4] mt-1.5 font-medium">
                      {tile.sub}
                    </div>
                  </div>
                  <span className="shrink-0 w-9 h-9 rounded-full bg-white/10 group-hover:bg-[#F5B700] text-white group-hover:text-[#0D0F12] inline-flex items-center justify-center transition-colors">
                    <ArrowUpRight size={16} />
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
