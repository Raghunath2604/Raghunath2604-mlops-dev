import React, { useRef } from 'react';
import { ArrowDownRight, Cpu, Thermometer } from 'lucide-react';

const EDGE_DEVICES = [
  {
    id: 'orin-nx',
    tag: 'JETSON ORIN NX',
    shortTag: 'ORIN NX',
    name: 'NVIDIA Jetson Orin NX Carrier',
    image: '/devices/jetson-orin-nx.webp',
    width: 720,
    height: 480,
    alt: 'Real NVIDIA Jetson Orin NX bare silicon die TE980M-A1 mounted on an industrial green carrier PCB with RS-485 terminal',
    tops: '100 TOPS INT8',
    runtime: 'TensorRT 10 · CUDA 12',
    guard: '80% RAM / 78°C batch=4→1',
    compilerMatch: 'NVIDIA Jetson Orin',
    presetId: 'qwen',
    specs: 'Unified 16 GB LPDDR5 · Dual MIPI CSI-2 · PoE+ Vision & GGUF SLM',
  },
  {
    id: 'rk3588',
    tag: 'ROCKCHIP RK3588',
    shortTag: 'RK3588 NPU',
    name: 'Radxa ROCK 5B (ARM64 NPU)',
    image: '/devices/rock5b-rk3588.webp',
    width: 419,
    height: 560,
    alt: 'Real Radxa ROCK 5B board showing Rockchip RK3588 silicon die, SK Hynix LPDDR4x memory, and M.2 slot',
    tops: '6 TOPS Tri-Core NPU',
    runtime: 'RKNN Toolkit2 · INT8',
    guard: 'bsdiff4 97.1% cellular OTA',
    compilerMatch: 'Rockchip RK3588 NPU',
    presetId: 'vision',
    specs: 'Quad Cortex-A76 + A55 · Dual 2.5GbE · M.2 PCIe Gen3 x4',
  },
  {
    id: 'rpi5-hailo',
    tag: 'RASPBERRY PI 5 + HAILO-8',
    shortTag: 'RPI 5 + HAILO-8',
    name: 'Raspberry Pi 5 AI Kit Host',
    image: '/devices/rpi5.webp',
    width: 720,
    height: 480,
    alt: 'Real Raspberry Pi 5 single board computer with Broadcom BCM2712 processor, RP1 I/O controller, and PCIe FPC connector',
    tops: '26 TOPS M.2 NPU',
    runtime: 'HailoRT HEF · ONNX Runtime',
    guard: '~4.5 MB .tgz · 10.8 MB bin',
    compilerMatch: 'Hailo-8 / 8L',
    presetId: 'vision',
    specs: 'PCIe Gen3 HAT+ · Dual 4-lane MIPI CSI · Low-power factory inspection',
  },
  {
    id: 'jetson-nano',
    tag: 'JETSON NANO DEV KIT',
    shortTag: 'JETSON NANO',
    name: 'Jetson Developer Kit + Fin Sink',
    image: '/devices/jetson-nano.webp',
    width: 600,
    height: 600,
    alt: 'Real NVIDIA Jetson Developer Kit with extruded black anodized heatsink fins, Gigabit Ethernet, and SO-DIMM compute module',
    tops: '472 GFLOPS FP16',
    runtime: 'TensorRT FP16 · ONNX',
    guard: '<300ms rollback (294ms median)',
    compilerMatch: 'NVIDIA Jetson Orin',
    presetId: 'phi',
    specs: 'Anodized passive thermal stack · Drop-in PoE retrofit fleet node',
  },
];

export function RealHardwareFleet({ onSelectBoard }) {
  const sectionRef = useRef(null);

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
    <section
      id="hardware"
      ref={sectionRef}
      className="band-bone py-20 md:py-28 border-b border-[rgba(17,18,20,0.09)] overflow-hidden"
    >
      <div className="max-w-[1320px] mx-auto px-5 md:px-10 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[rgba(17,18,20,0.09)]">
          <div className="space-y-3 max-w-[680px]">
            <div className="kicker-index">
              Field Silicon
            </div>
            <h2 className="font-display font-medium text-[clamp(1.8rem,2.8vw,2.45rem)] leading-[1.06] tracking-[-0.03em] text-[#111214]">
              Unified runtime profiles across ARM64, CUDA, and NPU silicon.
            </h2>
          </div>

          <p className="text-[15px] text-[#4D515A] max-w-[440px] leading-relaxed">
            When supply chains shift overnight from NVIDIA Jetson to Rockchip RK3588 or Hailo-8,
            mlopsde.me keeps every board on one pipeline. Pick a target to inspect its compiled runtime and thermal thresholds.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {EDGE_DEVICES.map((dev) => (
            <article
              key={dev.id}
              className="group bg-white rounded-[8px] border border-[rgba(17,18,20,0.09)] hover:border-[rgba(17,18,20,0.2)] overflow-hidden flex flex-col justify-between transition-colors"
            >
              <div>
                <div className="relative aspect-[4/3] bg-[#EAE8E3] overflow-hidden border-b border-[rgba(17,18,20,0.09)]">
                  <img
                    src={dev.image}
                    alt={dev.alt}
                    width={dev.width}
                    height={dev.height}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.025]"
                  />
                </div>

                <div className="p-5 space-y-2">
                  <div className="font-mono-tech text-[10.5px] font-medium tracking-[0.06em] uppercase text-[#B9380D]">
                    {dev.tag}
                  </div>
                  <h3 className="font-display font-medium text-[17.5px] leading-snug tracking-[-0.02em] text-[#111214]">
                    {dev.name}
                  </h3>
                  <p className="text-[13px] text-[#4D515A] leading-relaxed">{dev.specs}</p>
                </div>
              </div>

              <div className="px-5 pb-5 space-y-3">
                <div className="border-t border-[rgba(17,18,20,0.09)] pt-3 space-y-1.5 font-mono-tech text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#565A63] inline-flex items-center gap-1">
                      <Cpu size={11} className="text-[#C2410C]" /> Peak
                    </span>
                    <span className="font-medium text-[#111214]">{dev.tops}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#565A63]">Runtime</span>
                    <span className="text-[#111214]">{dev.runtime}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#565A63] inline-flex items-center gap-1 shrink-0">
                      <Thermometer size={11} className="text-[#135D33]" /> Guard
                    </span>
                    <span className="text-[#135D33] font-medium text-right whitespace-nowrap">{dev.guard}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleInspect(dev)}
                  className="seg-inline w-full pt-3 mt-1 border-t border-[rgba(17,18,20,0.09)] text-[#111214] hover:text-[#C2410C] font-mono-tech text-[11px] font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap bg-transparent"
                >
                  <span>Compile for {dev.shortTag}</span>
                  <ArrowDownRight size={13} className="shrink-0" />
                </button>
              </div>
            </article>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 font-mono-tech text-[11px] text-[#565A63]">
          <span>Verified physical hardware photography · Wikimedia Commons CC BY / CC BY-SA</span>
          <span>Apache 2.0 arm64 &amp; x86_64 binaries</span>
        </div>
      </div>
    </section>
  );
}
