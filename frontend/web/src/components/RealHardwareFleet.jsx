import React from 'react';
import { ArrowUpRight } from 'lucide-react';

const EDGE_DEVICES = [
  {
    id: 'orin-nx',
    index: '01',
    name: 'NVIDIA Jetson Orin NX',
    image: '/devices/jetson-orin-nx.webp',
    width: 720,
    height: 480,
    alt: 'NVIDIA Jetson Orin NX silicon module on carrier board',
    spec: '100 TOPS INT8 · TensorRT 10 · CUDA 12',
    compilerMatch: 'NVIDIA Jetson Orin',
    presetId: 'qwen',
    featured: true,
  },
  {
    id: 'rk3588',
    index: '02',
    name: 'Radxa ROCK 5B (RK3588)',
    image: '/devices/rock5b-rk3588.webp',
    width: 419,
    height: 560,
    alt: 'Radxa ROCK 5B board featuring Rockchip RK3588 NPU',
    spec: '6 TOPS NPU · RKNN-Toolkit2 INT8',
    compilerMatch: 'Rockchip RK3588 NPU',
    presetId: 'vision',
    featured: true,
  },
  {
    id: 'rpi5-hailo',
    index: '03',
    name: 'Raspberry Pi 5 + Hailo-8',
    image: '/devices/rpi5.webp',
    width: 720,
    height: 480,
    alt: 'Raspberry Pi 5 single-board computer paired with Hailo-8 NPU',
    spec: '26 TOPS M.2 · HailoRT HEF · 4.3 MB .tgz',
    compilerMatch: 'Hailo-8 / 8L',
    presetId: 'vision',
    featured: false,
  },
  {
    id: 'jetson-nano',
    index: '04',
    name: 'Jetson Nano Dev Kit',
    image: '/devices/jetson-nano.webp',
    width: 600,
    height: 600,
    alt: 'NVIDIA Jetson Developer Kit with passive anodized heatsink',
    spec: '472 GFLOPS FP16 · A/B rollback target',
    compilerMatch: 'NVIDIA Jetson Orin',
    presetId: 'phi',
    featured: false,
  },
];

export function RealHardwareFleet({ onSelectBoard }) {
  const handleInspect = (board) => {
    window.dispatchEvent(
      new CustomEvent('mlops:select-board', {
        detail: { presetId: board.presetId, targetMatch: board.compilerMatch },
      })
    );
    if (onSelectBoard) onSelectBoard(board);
    const el = document.getElementById('compiler');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section id="silicon" className="bg-white text-[#0D0F12] py-20 md:py-28 border-b border-[rgba(13,15,18,0.14)]">
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end pb-8 border-b border-[rgba(13,15,18,0.14)]">
          <div className="lg:col-span-7 space-y-3">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#595E67]">
              ■ Supported Silicon
            </div>
            <h2 className="font-normal text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.06] tracking-[-0.03em] text-[#0D0F12]">
              One binary across every board on the floor.
            </h2>
          </div>
          <p className="lg:col-span-5 font-serif-editorial text-[16px] leading-[1.55] text-[#3F434A] max-w-[440px]">
            When chip lead times shift between NVIDIA, Rockchip, and Hailo, the deployment pipeline
            stays identical. Select a platform to inspect its target compiler profile.
          </p>
        </div>

        {/* Anduril / Harbinger asymmetric 0px photo bento — locked row heights, unified dark grading */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {EDGE_DEVICES.map((dev, i) => (
            <button
              key={dev.id}
              type="button"
              onClick={() => handleInspect(dev)}
              className={`group relative overflow-hidden bg-[#14161A] text-left cursor-pointer border-0 p-0 ${
                i === 0
                  ? 'md:col-span-7 aspect-[16/10] md:aspect-auto md:h-[420px]'
                  : i === 1
                  ? 'md:col-span-5 aspect-[4/3] md:aspect-auto md:h-[420px]'
                  : 'md:col-span-6 aspect-[16/10] md:aspect-auto md:h-[340px]'
              }`}
            >
              <img
                src={dev.image}
                alt={dev.alt}
                width={dev.width}
                height={dev.height}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-center brightness-[0.86] contrast-[1.06] saturate-[0.82] transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(13,15,18,0.18) 0%, rgba(13,15,18,0.34) 48%, rgba(13,15,18,0.92) 100%)',
                }}
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex items-end justify-between gap-4 text-[#F1EFE8]">
                <div className="space-y-1">
                  <div className="font-mono-tech text-[10.5px] uppercase tracking-[0.12em] text-[#F1EFE8]/90">
                    {dev.index} &mdash; {dev.spec}
                  </div>
                  <h3 className="font-medium text-[clamp(1.2rem,1.8vw,1.6rem)] tracking-[-0.02em] leading-tight">
                    {dev.name}
                  </h3>
                </div>
                <ArrowUpRight size={18} className="shrink-0 opacity-85 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
