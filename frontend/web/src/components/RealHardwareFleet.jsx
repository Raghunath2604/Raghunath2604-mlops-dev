import React from 'react';
import { ArrowRight } from 'lucide-react';

const EDGE_DEVICES = [
  {
    id: 'orin-nx',
    name: 'NVIDIA Jetson Orin NX',
    image: '/devices/jetson-orin-nx.webp',
    width: 720,
    height: 480,
    alt: 'NVIDIA Jetson Orin NX module on carrier PCB',
    tops: '100 TOPS INT8',
    runtime: 'TensorRT 10 · CUDA 12',
    guard: '80% RAM / 78°C batch 4→1',
    compilerMatch: 'NVIDIA Jetson Orin',
    presetId: 'qwen',
    notes: '16 GB LPDDR5 unified memory · PoE+ vision & GGUF SLM',
  },
  {
    id: 'rk3588',
    name: 'Radxa ROCK 5B (RK3588)',
    image: '/devices/rock5b-rk3588.webp',
    width: 419,
    height: 560,
    alt: 'Radxa ROCK 5B board with Rockchip RK3588 SoC',
    tops: '6 TOPS NPU',
    runtime: 'RKNN-Toolkit2 INT8',
    guard: '97.1% smaller bsdiff4 OTA',
    compilerMatch: 'Rockchip RK3588 NPU',
    presetId: 'vision',
    notes: 'Cortex-A76 + A55 · Dual 2.5GbE · M.2 PCIe Gen3',
  },
  {
    id: 'rpi5-hailo',
    name: 'Raspberry Pi 5 + Hailo-8',
    image: '/devices/rpi5.webp',
    width: 720,
    height: 480,
    alt: 'Raspberry Pi 5 board for Hailo-8 AI Kit',
    tops: '26 TOPS M.2 NPU',
    runtime: 'HailoRT HEF · ONNX',
    guard: '4.3 MB .tgz static agent',
    compilerMatch: 'Hailo-8 / 8L',
    presetId: 'vision',
    notes: 'PCIe Gen3 HAT+ · Low-power factory inspection',
  },
  {
    id: 'jetson-nano',
    name: 'Jetson Nano Dev Kit',
    image: '/devices/jetson-nano.webp',
    width: 600,
    height: 600,
    alt: 'NVIDIA Jetson Developer Kit with passive heatsink',
    tops: '472 GFLOPS FP16',
    runtime: 'TensorRT FP16 · ONNX',
    guard: '294ms median local rollback',
    compilerMatch: 'NVIDIA Jetson Orin',
    presetId: 'phi',
    notes: 'Passive fin sink · Drop-in PoE retrofit node',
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
    <section id="hardware" className="bg-[#F8F9FA] py-16 md:py-24 border-b border-[#E2E8F0]">
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 space-y-8">
        <div className="max-w-[680px] space-y-2.5">
          <h2 className="font-semibold text-[clamp(1.6rem,2.5vw,2.05rem)] leading-[1.15] tracking-[-0.025em] text-[#0F172A]">
            Supported field hardware
          </h2>
          <p className="text-[15.5px] text-[#475569] leading-[1.6]">
            Most fleets end up mixing NVIDIA, Rockchip, and Hailo boards when supply gets tight.
            The same agent binary and manifest format manage all of them. Click any board to load
            its compiler profile below.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {EDGE_DEVICES.map((dev) => (
            <button
              key={dev.id}
              type="button"
              onClick={() => handleInspect(dev)}
              className="group text-left bg-white rounded-[8px] border border-[#E2E8F0] hover:border-[#94A3B8] overflow-hidden flex flex-col justify-between transition-colors cursor-pointer"
            >
              <div>
                <div className="aspect-[4/3] bg-[#F1F5F9] overflow-hidden border-b border-[#E2E8F0]">
                  <img
                    src={dev.image}
                    alt={dev.alt}
                    width={dev.width}
                    height={dev.height}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>
                <div className="p-4 space-y-1.5">
                  <h3 className="font-semibold text-[15px] text-[#0F172A]">{dev.name}</h3>
                  <p className="text-[12.5px] text-[#475569] leading-relaxed">{dev.notes}</p>
                </div>
              </div>

              <div className="px-4 pb-4 pt-3 border-t border-[#F1F5F9] space-y-1 font-mono-tech text-[11px] text-[#475569]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Compute</span>
                  <span className="text-[#0F172A] font-medium">{dev.tops}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Runtime</span>
                  <span className="text-[#0F172A] truncate">{dev.runtime}</span>
                </div>
                <div className="pt-2 flex items-center justify-between text-[#1D4ED8] font-sans font-medium text-[12px]">
                  <span>Inspect profile</span>
                  <ArrowRight size={13} />
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
