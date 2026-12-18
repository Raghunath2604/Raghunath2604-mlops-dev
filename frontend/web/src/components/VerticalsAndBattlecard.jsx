import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Factory, Navigation, Shield } from 'lucide-react';

const COMPARISON_ROWS = [
  {
    capability: 'Compile Once, Deploy Anywhere',
    mlops: 'TensorRT, Hailo HEF, RKNN, OpenVINO, CoreML + GGUF',
    aws: 'ONNX / Neo partial',
    ei: 'MCU / EON focus',
    wb: 'Experiment tracking only',
  },
  {
    capability: 'Local Fault Recovery',
    mlops: '294ms Local Rollback (zero cloud dependency)',
    aws: 'Manual fleet re-deploy',
    ei: 'Device reboot required',
    wb: 'No device daemon',
  },
  {
    capability: 'OTA Binary Transfer',
    mlops: '97.1% Bandwidth Saved (bsdiff4 + 14.2 MB LoRA)',
    aws: 'Full artifact pulls',
    ei: 'Full firmware image',
    wb: 'No delta patching',
  },
  {
    capability: 'Cryptographic Verification',
    mlops: 'Ed25519 Signed Manifests + SLSA L3 Provenance',
    aws: 'IAM / S3 presigned',
    ei: 'Cloud build token',
    wb: 'Artifact hashes only',
  },
  {
    capability: 'Unified Vision + SLM Lifecycle',
    mlops: 'ONNX + GGUF (Qwen 2.5, Phi-3.5) + LoRA Swap',
    aws: 'Separate containers',
    ei: 'Classifier / keyword only',
    wb: 'Cloud training focus',
  },
  {
    capability: 'Thermal & Unified RAM Watchdog',
    mlops: 'batch=4->1 throttle at 80%/78°C + <300ms OOM save',
    aws: 'CloudWatch polling',
    ei: 'None',
    wb: 'None',
  },
];

export function VerticalsAndBattlecard() {
  return (
    <section className="band-bone py-14 md:py-20">
      <div className="max-w-[1340px] mx-auto px-5 md:px-10 space-y-16">
        {/* Focused Beachhead Verticals (#verticals) */}
        <motion.div
          id="verticals"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.5 }}
          className="space-y-8"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <div className="kicker-index mb-3">
                06 — Field Deployments
              </div>
              <h2 className="font-display font-semibold text-[clamp(1.7rem,2.7vw,2.28rem)] leading-[1.1] tracking-[-0.018em] text-[#111214]">
                Engineered for environments where cloud links drop.
              </h2>
            </div>
            <p className="text-sm text-[#4D515A] max-w-[380px]">
              Built for factory vision cells, clinical imaging carts, retail checkout, and autonomous
              robotics where an unreachable cloud halts operations.
            </p>
          </div>

          <div className="refero-frame">
            <div className="refero-grid grid-cols-1 md:grid-cols-2">
              <div className="refero-cell overflow-hidden flex flex-col justify-between">
                <div className="aspect-[16/9] bg-[#EAE8E3] border-b border-black/8 overflow-hidden">
                  <img
                    src="/use-cases/manufacturing-real.webp"
                    alt="SMT PCB inspection camera wired to a fanless industrial AI edge controller"
                    width="1200"
                    height="800"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="p-8 md:p-9 flex flex-col justify-between flex-1 space-y-6">
                  <div className="space-y-3">
                    <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#FF5A1F]">
                      [01] &middot; Factory Lines
                    </div>
                    <h3 className="font-display font-bold text-2xl text-[#111214]">
                      Industrial Vision &amp; Factory Automation
                    </h3>
                    <p className="text-sm text-[#4D515A] leading-relaxed">
                      Built for factory system integrators running defect-detection cameras on isolated
                      PoE LANs across Jetson Orin &amp; RK3588. Detects lighting drift and thermal spikes,
                      rolling back in 294ms without halting the conveyor PLC.
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-black/8">
                    <span className="font-mono-tech text-xs text-[#52565F]">
                      Air-Gapped SQLite WAL
                    </span>
                    <a
                      href="/use-cases/manufacturing"
                      className="inline-flex items-center gap-1.5 font-mono-tech text-xs font-semibold text-[#111214] hover:text-[#FF5A1F] transition-colors"
                    >
                      Inspect architecture <ArrowRight size={13} />
                    </a>
                  </div>
                </div>
              </div>

              <div className="refero-cell overflow-hidden flex flex-col justify-between">
                <div className="aspect-[16/9] bg-[#EAE8E3] border-b border-black/8 overflow-hidden">
                  <img
                    src="/lab-bench-real.webp"
                    alt="Edge hardware workbench running embedded Jetson carrier telemetry and logic probing"
                    width="1200"
                    height="800"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="p-8 md:p-9 flex flex-col justify-between flex-1 space-y-6">
                  <div className="space-y-3">
                    <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#FF5A1F]">
                      [02] &middot; UAV &amp; Field Robotics
                    </div>
                    <h3 className="font-display font-bold text-2xl text-[#111214]">
                      Autonomous Drones &amp; Agri/Field Robotics
                    </h3>
                    <p className="text-sm text-[#4D515A] leading-relaxed">
                      Engineered for intermittent 4G/5G/satellite <code className="font-mono-tech text-xs">wwan0</code>{' '}
                      links. Ships 14.2 MB <code className="font-mono-tech text-xs">bsdiff4</code> LoRA
                      patches instead of 2.5 GB base weights and holds raw frames until docked on Wi-Fi.
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-black/8">
                    <span className="font-mono-tech text-xs text-[#52565F]">
                      97.1% Smaller Delta OTA
                    </span>
                    <a
                      href="/benchmarks"
                      className="inline-flex items-center gap-1.5 font-mono-tech text-xs font-semibold text-[#111214] hover:text-[#FF5A1F] transition-colors"
                    >
                      View cellular ROI <ArrowRight size={13} />
                    </a>
                  </div>
                </div>
              </div>

              <a
                href="/use-cases/medical"
                className="group refero-cell-bone overflow-hidden flex flex-col sm:flex-row items-stretch"
              >
                <div className="sm:w-48 aspect-[16/10] sm:aspect-auto shrink-0 bg-[#EAE8E3] overflow-hidden border-b sm:border-b-0 sm:border-r border-black/8">
                  <img
                    src="/use-cases/medical-real.webp"
                    alt="Hospital diagnostic imaging cart powered by an embedded edge inference unit"
                    width="1200"
                    height="800"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-6 flex flex-col justify-between gap-2">
                  <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#FF5A1F]">
                    [03] &middot; Clinical Edge
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#111214]">
                    Medical Imaging &amp; Diagnostic Carts
                  </h3>
                  <p className="text-xs text-[#4D515A] leading-relaxed">
                    SHA-256 hash-chained immutable audit logs with on-premise patient-data residency.
                  </p>
                  <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] font-semibold text-[#111214] group-hover:text-[#FF5A1F]">
                    Read clinical architecture <ArrowRight size={12} />
                  </span>
                </div>
              </a>

              <a
                href="/use-cases/retail"
                className="group refero-cell-bone overflow-hidden flex flex-col sm:flex-row items-stretch"
              >
                <div className="sm:w-48 aspect-[16/10] sm:aspect-auto shrink-0 bg-[#EAE8E3] overflow-hidden border-b sm:border-b-0 sm:border-r border-black/8">
                  <img
                    src="/use-cases/retail-real.webp"
                    alt="Retail aisle and self-checkout POS vision counter with PoE ceiling camera"
                    width="1200"
                    height="800"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-6 flex flex-col justify-between gap-2">
                  <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#FF5A1F]">
                    [04] &middot; Store Fleets
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#111214]">
                    Retail Checkout &amp; Shelf Vision
                  </h3>
                  <p className="text-xs text-[#4D515A] leading-relaxed">
                    Detect SKU packaging drift across multi-store camera fleets and gate rollouts by store traffic.
                  </p>
                  <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] font-semibold text-[#111214] group-hover:text-[#FF5A1F]">
                    Read retail architecture <ArrowRight size={12} />
                  </span>
                </div>
              </a>
            </div>
          </div>
        </motion.div>

        {/* Open Architectural Matrix (#comparison) */}
        <motion.div
          id="comparison"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.5 }}
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-black/10">
            <div>
              <div className="kicker-index mb-2">
                07 — Architecture Comparison
              </div>
              <h2 className="font-display font-semibold text-[clamp(1.65rem,2.6vw,2.2rem)] leading-[1.1] tracking-[-0.018em] text-[#111214]">
                Why edge teams replace cloud wrappers
              </h2>
            </div>
            <span className="font-mono-tech text-xs text-[#52565F]">
              Measured against documented platform limits
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-black/15 font-mono-tech text-[11px] uppercase tracking-wider text-[#52565F]">
                  <th className="py-4 pr-4 font-medium">Capability</th>
                  <th className="py-4 px-5 bg-white text-[#111214] border-t-2 border-t-[#FF5A1F] border-x border-black/8 font-bold">mlopsde.me</th>
                  <th className="py-4 px-4 font-medium">AWS SAGEMAKER EDGE</th>
                  <th className="py-4 px-4 font-medium">EDGE IMPULSE</th>
                  <th className="py-4 px-4 font-medium">WEIGHTS &amp; BIASES</th>
                </tr>
              </thead>
              <tbody className="text-[13.5px] divide-y divide-black/8">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability}>
                    <td className="py-4 pr-4 font-display font-semibold text-[#111214]">{row.capability}</td>
                    <td className="py-4 px-5 bg-white font-medium text-[#111214] border-x border-black/8">
                      <span className="inline-flex items-start gap-2">
                        <Check size={15} className="text-[#135D33] shrink-0 mt-0.5" />
                        <span>{row.mlops}</span>
                      </span>
                    </td>
                    <td className="py-4 px-4 text-[#52565F]">{row.aws}</td>
                    <td className="py-4 px-4 text-[#52565F]">{row.ei}</td>
                    <td className="py-4 px-4 text-[#52565F]">{row.wb}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
