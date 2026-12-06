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
    <section className="band-bone py-20 md:py-28">
      <div className="max-w-[1340px] mx-auto px-5 md:px-10 space-y-24">
        {/* Focused Beachhead Verticals (#verticals) */}
        <motion.div
          id="verticals"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.5 }}
          className="space-y-10"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 font-mono-tech text-[11px] tracking-[0.08em] text-[#7C808B] mb-3">
                <span className="text-[#FF5A1F] font-semibold">[ 5 / 6 ]</span>
                <span>FOCUSED ENGINEERING BEACHHEADS</span>
              </div>
              <h2 className="font-display font-bold text-[clamp(2rem,3.5vw,2.9rem)] leading-[1.06] text-[#111214]">
                Built for lines &amp; missions where{' '}
                <span className="font-serif-accent text-[clamp(2.2rem,3.8vw,3.15rem)]">
                  offline downtime
                </span>{' '}
                isn&apos;t an option.
              </h2>
            </div>
            <p className="text-sm text-[#4D515A] max-w-[360px]">
              Deep execution in two urgent edge verticals before broad horizontal sprawl.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-3xl bg-white p-8 md:p-10 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-xl bg-[#111214] text-white grid place-items-center">
                    <Factory size={18} />
                  </span>
                  <span className="font-mono-tech text-[11px] text-[#7C808B]">
                    BEACHHEAD A &middot; FACTORY LINES
                  </span>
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
                <span className="font-mono-tech text-xs text-[#111214]">
                  Air-Gapped SQLite WAL
                </span>
                <a
                  href="/use-cases/manufacturing.html"
                  className="inline-flex items-center gap-1.5 font-mono-tech text-xs font-semibold text-[#FF5A1F] hover:underline"
                >
                  Inspect Architecture <ArrowRight size={13} />
                </a>
              </div>
            </div>

            <div className="rounded-3xl bg-white p-8 md:p-10 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-xl bg-[#FF5A1F] text-white grid place-items-center">
                    <Navigation size={18} />
                  </span>
                  <span className="font-mono-tech text-[11px] text-[#7C808B]">
                    BEACHHEAD B &middot; UAV &amp; ROBOTICS
                  </span>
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
                <span className="font-mono-tech text-xs text-[#111214]">
                  97.1% Smaller Delta OTA
                </span>
                <a
                  href="/benchmarks.html"
                  className="inline-flex items-center gap-1.5 font-mono-tech text-xs font-semibold text-[#FF5A1F] hover:underline"
                >
                  View Cellular ROI <ArrowRight size={13} />
                </a>
              </div>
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
              <div className="flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-widest text-[#7C808B] mb-2">
                <Shield size={13} className="text-[#FF5A1F]" />
                Architecture Matrix
              </div>
              <h2 className="font-display font-bold text-[clamp(1.7rem,3vw,2.35rem)] text-[#111214]">
                Why edge teams switch from legacy wrappers
              </h2>
            </div>
            <span className="font-mono-tech text-xs text-[#52565F]">
              Measured against public platform behavior
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-black/12 font-mono-tech text-[11px] uppercase tracking-wider text-[#7C808B]">
                  <th className="py-4 pr-4">Capability</th>
                  <th className="py-4 px-5 bg-white text-[#111214] rounded-t-2xl">mlopsde.me</th>
                  <th className="py-4 px-4">AWS SAGEMAKER EDGE</th>
                  <th className="py-4 px-4">EDGE IMPULSE</th>
                  <th className="py-4 px-4">WEIGHTS &amp; BIASES</th>
                </tr>
              </thead>
              <tbody className="text-[13px] divide-y divide-black/8">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability}>
                    <td className="py-4 pr-4 font-semibold text-[#111214]">{row.capability}</td>
                    <td className="py-4 px-5 bg-white font-medium text-[#111214]">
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
