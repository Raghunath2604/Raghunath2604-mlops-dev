import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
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
    guard: '~4.3–4.7 MB .tgz (~10.3–11.2 MB bin)',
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
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });
  const oddColumnY = useTransform(scrollYProgress, [0, 1], [6, -6]);
  const evenColumnY = useTransform(scrollYProgress, [0, 1], [-5, 6]);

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
      className="band-bone py-14 md:py-20 border-b border-black/8 overflow-hidden"
    >
      <div className="max-w-[1340px] mx-auto px-5 md:px-10 space-y-10">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45 }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-black/10"
        >
          <div className="space-y-3 max-w-[680px]">
            <div className="kicker-index">
              02 — Supported Field Silicon
            </div>
            <h2 className="font-display font-semibold text-[clamp(1.7rem,2.7vw,2.28rem)] leading-[1.1] tracking-[-0.018em] text-[#111214]">
              Unified runtime profiles across ARM64, CUDA, and NPU silicon.
            </h2>
          </div>

          <p className="text-[15px] text-[#4D515A] max-w-[440px] leading-relaxed">
            When supply chains shift overnight from NVIDIA Jetson to Rockchip RK3588 or Hailo-8,
            mlopsde.me keeps every board on one pipeline. Pick a target to inspect its compiled runtime and thermal thresholds.
          </p>
        </motion.div>

        <div className="refero-frame">
          <div className="refero-grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 items-stretch">
            {EDGE_DEVICES.map((dev, idx) => (
              <motion.article
                key={dev.id}
                style={{ y: idx % 2 === 0 ? oddColumnY : evenColumnY }}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45, delay: idx * 0.06 }}
                className="group refero-cell flex flex-col justify-between"
              >
                <div>
                  <div className="px-4 py-2 border-b border-black/8 flex items-center justify-between bg-[#FAF9F6]">
                    <span className="refero-index text-[#FF5A1F]">[0{idx + 1}]</span>
                    <span className="refero-index">{dev.shortTag}</span>
                  </div>
                  <div className="relative aspect-[4/3] bg-[#EAE8E3] overflow-hidden border-b border-black/8">
                    <img
                      src={dev.image}
                      alt={dev.alt}
                      width={dev.width}
                      height={dev.height}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                    />
                  </div>

                  <div className="p-5 space-y-2.5">
                    <div className="font-mono-tech text-[10.5px] font-semibold tracking-[0.06em] uppercase text-[#FF5A1F]">
                      {dev.tag}
                    </div>
                    <h3 className="font-display font-bold text-[17.5px] leading-snug tracking-[-0.02em] text-[#111214]">
                      {dev.name}
                    </h3>
                    <p className="text-[12.5px] text-[#4D515A] leading-relaxed">{dev.specs}</p>
                  </div>
                </div>

                <div className="px-5 pb-5 space-y-3">
                  <div className="border-t border-black/10 pt-3 space-y-1.5 font-mono-tech text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#52565F] inline-flex items-center gap-1">
                        <Cpu size={11} className="text-[#FF5A1F]" /> Peak
                      </span>
                      <span className="font-semibold text-[#111214]">{dev.tops}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#52565F]">Runtime</span>
                      <span className="text-[#111214] truncate">{dev.runtime}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#52565F] inline-flex items-center gap-1">
                        <Thermometer size={11} className="text-[#135D33]" /> Guard
                      </span>
                      <span className="text-[#135D33] font-medium truncate">{dev.guard}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleInspect(dev)}
                    className="w-full pt-3 mt-1 border-t border-black/8 text-[#111214] hover:text-[#FF5A1F] font-mono-tech text-[11px] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap bg-transparent"
                  >
                    <span className="truncate">Compile for {dev.shortTag}</span>
                    <ArrowDownRight size={13} className="shrink-0" />
                  </button>
                </div>
              </motion.article>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 font-mono-tech text-[11px] text-[#565A63]">
          <span>Verified physical hardware photography &middot; Wikimedia Commons CC BY / CC BY-SA</span>
          <span>Zero synthetic device renders &middot; Apache 2.0 arm64 &amp; x86_64 binaries</span>
        </div>
      </div>
    </section>
  );
}
