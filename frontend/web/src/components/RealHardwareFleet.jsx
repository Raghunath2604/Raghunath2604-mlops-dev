import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowDownRight, Cpu, Thermometer } from 'lucide-react';

const EDGE_DEVICES = [
  {
    id: 'orin-nx',
    tag: 'JETSON ORIN NX',
    shortTag: 'ORIN NX',
    name: 'NVIDIA Jetson Orin NX Carrier',
    image: '/devices/jetson-orin-nx.jpg',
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
    image: '/devices/rock5b-rk3588.jpg',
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
    image: '/devices/rpi5.jpg',
    alt: 'Real Raspberry Pi 5 single board computer with Broadcom BCM2712 processor, RP1 I/O controller, and PCIe FPC connector',
    tops: '26 TOPS M.2 NPU',
    runtime: 'HailoRT HEF · ONNX Runtime',
    guard: '7.4 MB static Go daemon',
    compilerMatch: 'Hailo-8 / 8L M.2 NPU',
    presetId: 'vision',
    specs: 'PCIe Gen3 HAT+ · Dual 4-lane MIPI CSI · Low-power factory inspection',
  },
  {
    id: 'jetson-nano',
    tag: 'JETSON NANO DEV KIT',
    shortTag: 'JETSON NANO',
    name: 'Jetson Developer Kit + Fin Sink',
    image: '/devices/jetson-nano.jpg',
    alt: 'Real NVIDIA Jetson Developer Kit with extruded black anodized heatsink fins, Gigabit Ethernet, and SO-DIMM compute module',
    tops: '472 GFLOPS FP16',
    runtime: 'TensorRT FP16 · ONNX',
    guard: '294ms Slot-A/B SQLite rollback',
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
      className="band-bone py-20 md:py-28 border-b border-black/8 overflow-hidden"
    >
      <div className="max-w-[1340px] mx-auto px-5 md:px-10 space-y-12">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45 }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-black/10"
        >
          <div className="space-y-3 max-w-[680px]">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#7C808B]">
              Verified Silicon Fleet
            </div>
            <h2 className="font-display font-bold text-[clamp(2rem,3.6vw,3rem)] leading-[1.06] text-[#111214]">
              Tested on physical{' '}
              <span className="font-serif-accent text-[clamp(2.2rem,3.9vw,3.25rem)]">
                hardware
              </span>
              , never simulated stubs.
            </h2>
          </div>

          <p className="text-[15px] text-[#4D515A] max-w-[440px] leading-relaxed">
            When supply chains shift overnight from NVIDIA Jetson to Rockchip RK3588 or Hailo-8,
            mlopsde.me keeps every board on one pipeline. Pick any target below to inspect its
            compiled runtime and thermal guardrails.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {EDGE_DEVICES.map((dev, idx) => (
            <motion.article
              key={dev.id}
              style={{ y: idx % 2 === 0 ? oddColumnY : evenColumnY }}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.45, delay: idx * 0.06 }}
              className="group rounded-2xl bg-white border border-black/10 overflow-hidden flex flex-col justify-between transition-colors hover:border-black/25 shadow-[0_14px_38px_-26px_rgba(17,18,20,0.16)]"
            >
              <div>
                <div className="relative aspect-[4/3] bg-[#EAE8E3] overflow-hidden border-b border-black/8">
                  <img
                    src={dev.image}
                    alt={dev.alt}
                    decoding="async"
                    className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-white/92 backdrop-blur-sm border border-black/10 font-mono-tech text-[10px] font-bold tracking-wider text-[#111214]">
                    {dev.tag}
                  </span>
                </div>

                <div className="p-5 space-y-3">
                  <h3 className="font-display font-bold text-[17px] leading-snug text-[#111214]">
                    {dev.name}
                  </h3>
                  <p className="text-xs text-[#52565F] leading-relaxed">{dev.specs}</p>
                </div>
              </div>

              <div className="px-5 pb-5 space-y-3">
                <div className="border-t border-black/8 pt-3 space-y-1.5 font-mono-tech text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#7C808B] inline-flex items-center gap-1">
                      <Cpu size={11} className="text-[#FF5A1F]" /> Peak
                    </span>
                    <span className="font-semibold text-[#111214]">{dev.tops}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#7C808B]">Runtime</span>
                    <span className="text-[#111214] truncate">{dev.runtime}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#7C808B] inline-flex items-center gap-1">
                      <Thermometer size={11} className="text-[#135D33]" /> Guard
                    </span>
                    <span className="text-[#135D33] font-medium truncate">{dev.guard}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleInspect(dev)}
                  className="w-full mt-1 py-2 px-3 rounded-[9px] bg-[#F4F3EE] hover:bg-[#111214] text-[#111214] hover:text-white font-mono-tech text-[11px] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="truncate">Compile &middot; {dev.shortTag}</span>
                  <ArrowDownRight size={13} className="shrink-0" />
                </button>
              </div>
            </motion.article>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 font-mono-tech text-[11px] text-[#7C808B]">
          <span>Verified physical hardware photography &middot; Wikimedia Commons CC BY / CC BY-SA</span>
          <span>Zero synthetic device renders &middot; Apache 2.0 arm64 &amp; x86_64 binaries</span>
        </div>
      </div>
    </section>
  );
}
