import React from 'react';
import { ArrowRight, Check } from 'lucide-react';

const COMPARISON_ROWS = [
  { capability: 'Compile Once, Deploy Anywhere', mlops: 'TensorRT, Hailo HEF, RKNN, OpenVINO, CoreML + GGUF', aws: 'ONNX / Neo partial', ei: 'MCU / EON focus', wb: 'Experiment tracking only' },
  { capability: 'Local Fault Recovery', mlops: '294ms Local Rollback (zero cloud dependency)', aws: 'Manual fleet re-deploy', ei: 'Device reboot required', wb: 'No device daemon' },
  { capability: 'OTA Binary Transfer', mlops: '97.1% Bandwidth Saved (bsdiff4 + 14.2 MB LoRA)', aws: 'Full artifact pulls', ei: 'Full firmware image', wb: 'No delta patching' },
  { capability: 'Cryptographic Verification', mlops: 'Ed25519 Signed Manifests + SLSA L3 Provenance', aws: 'IAM / S3 presigned', ei: 'Cloud build token', wb: 'Artifact hashes only' },
  { capability: 'Unified Vision + SLM Lifecycle', mlops: 'ONNX + GGUF (Qwen 2.5, Phi-3.5) + LoRA Swap', aws: 'Separate containers', ei: 'Classifier / keyword only', wb: 'Cloud training focus' },
  { capability: 'Thermal & Unified RAM Watchdog', mlops: 'batch=4->1 throttle at 80%/78°C + <300ms OOM save', aws: 'CloudWatch polling', ei: 'None', wb: 'None' },
];

export function VerticalsAndBattlecard() {
  return (
    <section className="bg-white py-16 md:py-24 border-b border-[#E2E8F0]">
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 space-y-20">
        <div id="verticals" className="space-y-8">
          <div className="max-w-[660px] space-y-2.5">
            <h2 className="font-semibold text-[clamp(1.6rem,2.5vw,2.05rem)] leading-[1.15] tracking-[-0.025em] text-[#0F172A]">
              Built for teams running inference offline
            </h2>
            <p className="text-[15.5px] text-[#475569] leading-[1.6]">
              Factory cells, medical carts, retail stores, and field robotics where dropping the
              WAN link cannot stop the machine.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <a href="/use-cases/manufacturing" className="group rounded-[8px] border border-[#E2E8F0] hover:border-[#94A3B8] overflow-hidden bg-white transition-colors flex flex-col">
              <div className="aspect-[16/9] bg-[#F1F5F9] border-b border-[#E2E8F0] overflow-hidden">
                <img src="/use-cases/manufacturing-real.webp?v=2" alt="SMT PCB inspection camera wired to industrial edge controller" width="1200" height="800" loading="lazy" decoding="async" className="w-full h-full object-cover" />
              </div>
              <div className="p-6 space-y-2 flex-1 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <h3 className="font-semibold text-[18px] text-[#0F172A]">Industrial Vision &amp; Factory Automation</h3>
                  <p className="text-[14px] text-[#475569] leading-relaxed">
                    Defect-detection cameras on isolated PoE LANs across Jetson Orin and RK3588. Rolls back in 294ms without halting the conveyor PLC.
                  </p>
                </div>
                <span className="pt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1D4ED8]">
                  Manufacturing guide <ArrowRight size={13} />
                </span>
              </div>
            </a>

            <a href="/benchmarks" className="group rounded-[8px] border border-[#E2E8F0] hover:border-[#94A3B8] overflow-hidden bg-white transition-colors flex flex-col">
              <div className="aspect-[16/9] bg-[#F1F5F9] border-b border-[#E2E8F0] overflow-hidden">
                <img src="/lab-bench-real.webp" alt="Embedded hardware lab bench with Jetson carrier and logic analyzer" width="1200" height="800" loading="lazy" decoding="async" className="w-full h-full object-cover" />
              </div>
              <div className="p-6 space-y-2 flex-1 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <h3 className="font-semibold text-[18px] text-[#0F172A]">Autonomous Drones &amp; Field Robotics</h3>
                  <p className="text-[14px] text-[#475569] leading-relaxed">
                    Built for metered cellular and satellite links. Ships 14.2 MB bsdiff4 LoRA patches instead of 2.5 GB base weights.
                  </p>
                </div>
                <span className="pt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1D4ED8]">
                  Bandwidth ROI calculator <ArrowRight size={13} />
                </span>
              </div>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <a href="/use-cases/medical" className="group rounded-[8px] border border-[#E2E8F0] hover:border-[#94A3B8] overflow-hidden bg-[#F8F9FA] flex flex-col sm:flex-row transition-colors">
              <div className="sm:w-44 aspect-[16/10] sm:aspect-auto shrink-0 bg-[#E2E8F0] overflow-hidden">
                <img src="/use-cases/medical-real.webp?v=2" alt="Diagnostic imaging cart with embedded inference unit" width="1200" height="800" loading="lazy" decoding="async" className="w-full h-full object-cover" />
              </div>
              <div className="p-5 flex flex-col justify-center gap-1.5">
                <h3 className="font-semibold text-[15.5px] text-[#0F172A]">Medical imaging carts</h3>
                <p className="text-[13px] text-[#475569]">Append-only SHA-256 audit logs with on-premise data residency.</p>
              </div>
            </a>
            <a href="/use-cases/retail" className="group rounded-[8px] border border-[#E2E8F0] hover:border-[#94A3B8] overflow-hidden bg-[#F8F9FA] flex flex-col sm:flex-row transition-colors">
              <div className="sm:w-44 aspect-[16/10] sm:aspect-auto shrink-0 bg-[#E2E8F0] overflow-hidden">
                <img src="/use-cases/retail-real.webp?v=2" alt="Retail self-checkout vision counter with PoE camera" width="1200" height="800" loading="lazy" decoding="async" className="w-full h-full object-cover" />
              </div>
              <div className="p-5 flex flex-col justify-center gap-1.5">
                <h3 className="font-semibold text-[15.5px] text-[#0F172A]">Retail checkout &amp; shelf vision</h3>
                <p className="text-[13px] text-[#475569]">Catch packaging drift across multi-store cameras before rollout completes.</p>
              </div>
            </a>
          </div>
        </div>

        <div id="comparison" className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-2">
            <h2 className="font-semibold text-[clamp(1.5rem,2.3vw,1.9rem)] leading-[1.15] tracking-[-0.025em] text-[#0F172A]">
              How it compares
            </h2>
            <span className="text-[12.5px] text-[#64748B]">Based on documented platform capabilities</span>
          </div>

          <div className="overflow-x-auto rounded-[8px] border border-[#E2E8F0]">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-[#E2E8F0] text-[12px] font-medium text-[#475569]">
                  <th className="py-3.5 px-4">Capability</th>
                  <th className="py-3.5 px-4 bg-[#EFF6FF] text-[#1D4ED8] font-semibold">mlopsde.me</th>
                  <th className="py-3.5 px-4">AWS SageMaker Edge</th>
                  <th className="py-3.5 px-4">Edge Impulse</th>
                  <th className="py-3.5 px-4">Weights &amp; Biases</th>
                </tr>
              </thead>
              <tbody className="text-[13px] divide-y divide-[#F1F5F9]">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability}>
                    <td className="py-3.5 px-4 font-medium text-[#0F172A]">{row.capability}</td>
                    <td className="py-3.5 px-4 bg-[#EFF6FF]/45 font-medium text-[#0F172A]">
                      <span className="inline-flex items-start gap-2">
                        <Check size={14} className="text-[#047857] shrink-0 mt-0.5" />
                        <span>{row.mlops}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[#64748B]">{row.aws}</td>
                    <td className="py-3.5 px-4 text-[#64748B]">{row.ei}</td>
                    <td className="py-3.5 px-4 text-[#64748B]">{row.wb}</td>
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
