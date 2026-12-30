import React from 'react';
import { ArrowRight } from 'lucide-react';

const COMPARISON_ROWS = [
  { capability: 'Compile Once, Deploy Anywhere', mlops: 'TensorRT, Hailo HEF, RKNN, OpenVINO, CoreML + GGUF', aws: 'ONNX / Neo partial', ei: 'MCU / EON focus', wb: 'Experiment tracking only' },
  { capability: 'Local Fault Recovery', mlops: 'Atomic A/B Rollback (<300ms target, zero cloud)', aws: 'Manual fleet re-deploy', ei: 'Device reboot required', wb: 'No device daemon' },
  { capability: 'OTA Binary Transfer', mlops: 'BSDIFF40 Delta (99.77% on uncompressed ONNX) + fallback', aws: 'Full artifact pulls', ei: 'Full firmware image', wb: 'No delta patching' },
  { capability: 'Cryptographic Verification', mlops: 'Ed25519 Signed Manifests + SLSA L3 Provenance', aws: 'IAM / S3 presigned', ei: 'Cloud build token', wb: 'Artifact hashes only' },
  { capability: 'Unified Vision + SLM Lifecycle', mlops: 'ONNX + GGUF (Qwen 2.5, Phi-3.5) + LoRA Swap', aws: 'Separate containers', ei: 'Classifier / keyword only', wb: 'Cloud training focus' },
  { capability: 'Thermal & Unified RAM Watchdog', mlops: 'batch=4->1 throttle at 80%/78°C + <300ms OOM save', aws: 'CloudWatch polling', ei: 'None', wb: 'None' },
];

export function VerticalsAndBattlecard() {
  return (
    <section id="verticals" className="bg-[#E6E4DD] text-[#0D0F12] py-20 md:py-28 border-b border-[rgba(13,15,18,0.16)]">
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 space-y-24">
        {/* Chapter 1 — Factory documentary split (full-bleed bespoke Leica photo) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-7 overflow-hidden bg-[#16181C]">
            <img
              src="/factory-editorial-v6.webp"
              alt="Matte-black industrial vision camera on aluminum gantry inspecting a PCB assembly line"
              width="1280"
              height="720"
              loading="lazy"
              decoding="async"
              className="w-full h-auto block aspect-[16/9] object-cover"
            />
          </div>
          <div className="lg:col-span-5 space-y-5">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#595E67]">
              ■ Field Deployment · 01
            </div>
            <h2 className="font-normal text-[clamp(1.85rem,3vw,2.6rem)] leading-[1.08] tracking-[-0.028em]">
              Industrial Vision &amp; Factory Automation
            </h2>
            <p className="font-serif-editorial text-[16.5px] leading-[1.58] text-[#3F434A]">
              Defect-detection cameras on air-gapped PoE LANs across Jetson Orin and RK3588. When a
              new model trips lighting drift or memory pressure, the agent reverts the active slot
              locally (&lt;300ms target) without halting the conveyor PLC.
            </p>
            <a href="/use-cases/manufacturing" className="arrow-link text-[#0D0F12] pt-2">
              <span>Read factory architecture</span>
              <span className="arrow-line" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Chapter 2 — Robotics / hangar compute bay split (reversed) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-5 space-y-5 order-2 lg:order-1">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#595E67]">
              ■ Field Deployment · 02
            </div>
            <h2 className="font-normal text-[clamp(1.85rem,3vw,2.6rem)] leading-[1.08] tracking-[-0.028em]">
              Autonomous Drones &amp; Field Robotics
            </h2>
            <p className="font-serif-editorial text-[16.5px] leading-[1.58] text-[#3F434A]">
              Built for intermittent LTE and satellite links. Instead of pulling 2.5 GB base weights,
              field units receive 14.2 MB signed bsdiff4 LoRA deltas and hold hard examples in a
              500 MB SQLite WAL buffer until docked on Wi-Fi.
            </p>
            <div className="flex flex-wrap gap-x-8 gap-y-2 pt-2 text-[13.5px]">
              <a href="/benchmarks" className="arrow-link text-[#0D0F12]">
                <span>Bandwidth ROI</span>
                <span className="arrow-line" aria-hidden="true" />
              </a>
              <a href="/use-cases/medical" className="text-[#3F434A] hover:text-[#0D0F12] inline-flex items-center gap-1">
                Medical carts <ArrowRight size={13} />
              </a>
              <a href="/use-cases/retail" className="text-[#3F434A] hover:text-[#0D0F12] inline-flex items-center gap-1">
                Retail vision <ArrowRight size={13} />
              </a>
            </div>
          </div>
          <div className="lg:col-span-7 overflow-hidden bg-[#16181C] order-1 lg:order-2">
            <img
              src="/field-compute-v6.webp"
              alt="Open ruggedized CNC aluminum autonomous robotics compute enclosure on dark concrete table"
              width="1280"
              height="720"
              loading="lazy"
              decoding="async"
              className="w-full h-auto block aspect-[16/9] object-cover"
            />
          </div>
        </div>

        {/* Exposed hairline comparison ledger */}
        <div id="comparison" className="space-y-6 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[rgba(13,15,18,0.22)]">
            <h2 className="font-normal text-[clamp(1.65rem,2.6vw,2.2rem)] tracking-[-0.025em]">
              Platform Comparison
            </h2>
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#595E67]">
              Documented capabilities
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[rgba(13,15,18,0.18)] font-mono-tech text-[10.5px] uppercase tracking-[0.1em] text-[#595E67]">
                  <th className="py-3.5 pr-4 font-normal">Capability</th>
                  <th className="py-3.5 px-4 text-[#0D0F12] font-medium">mlopsde.me</th>
                  <th className="py-3.5 px-4 font-normal">AWS SAGEMAKER EDGE</th>
                  <th className="py-3.5 px-4 font-normal">EDGE IMPULSE</th>
                  <th className="py-3.5 px-4 font-normal">WEIGHTS &amp; BIASES</th>
                </tr>
              </thead>
              <tbody className="text-[13.5px] divide-y divide-[rgba(13,15,18,0.12)]">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability}>
                    <td className="py-4 pr-4 font-medium text-[#0D0F12]">{row.capability}</td>
                    <td className="py-4 px-4 font-medium text-[#0D0F12]">{row.mlops}</td>
                    <td className="py-4 px-4 text-[#595E67]">{row.aws}</td>
                    <td className="py-4 px-4 text-[#595E67]">{row.ei}</td>
                    <td className="py-4 px-4 text-[#595E67]">{row.wb}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
