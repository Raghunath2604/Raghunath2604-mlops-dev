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
    <section className="py-10 px-4 md:px-8 space-y-10">
      <div className="max-w-[1260px] mx-auto space-y-10">
        {/* Beachhead Verticals (#verticals) */}
        <motion.div
          id="verticals"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55 }}
          className="atelier-frame p-6 sm:p-8 md:p-12"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[rgba(17,18,20,0.08)]">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <span className="font-mono-tech text-xs font-semibold text-[#FF5A1F]">
                  [ 05 / 06 ]
                </span>
                <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#828690]">
                  Focused Engineering Beachheads
                </span>
              </div>
              <h2 className="font-display font-bold text-[clamp(1.85rem,3.3vw,2.65rem)] leading-[1.08] text-[#111214]">
                Built for lines &amp; missions where{' '}
                <span className="font-serif-accent text-[clamp(2rem,3.5vw,2.9rem)]">
                  offline failure
                </span>{' '}
                costs real money.
              </h2>
            </div>
            <p className="text-sm text-[#4D515A] max-w-[360px]">
              Focused deeply on two high-urgency deployments where local auto-rollback and cellular
              delta savings pay back in week one.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="atelier-subcard p-7 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-xl bg-[#111214] text-white grid place-items-center">
                    <Factory size={18} />
                  </span>
                  <span className="font-mono-tech text-[11px] px-2.5 py-1 rounded-full bg-white border border-[rgba(17,18,20,0.09)] text-[#4D515A]">
                    BEACHHEAD A &middot; FACTORY LINES
                  </span>
                </div>
                <h3 className="font-display font-bold text-xl text-[#111214]">
                  Industrial Vision &amp; Factory Automation
                </h3>
                <p className="text-sm text-[#4D515A] leading-relaxed">
                  Embedded across Bengaluru and global manufacturing integrators running PCB,
                  weld, and surface-defect cameras over isolated PoE LANs. Detects lighting drift
                  and thermal throttling on Jetson Orin or RK3588, rolling back faulty updates in
                  294ms without halting the conveyor PLC.
                </p>
              </div>
              <div className="flex items-center justify-between pt-4 border-t border-[rgba(17,18,20,0.08)]">
                <span className="font-mono-tech text-xs text-[#111214]">
                  SQLite WAL Air-Gap Ready
                </span>
                <a
                  href="/use-cases/manufacturing.html"
                  className="inline-flex items-center gap-1.5 font-mono-tech text-xs font-semibold text-[#FF5A1F] hover:underline"
                >
                  Inspect Architecture <ArrowRight size={13} />
                </a>
              </div>
            </div>

            <div className="atelier-subcard p-7 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-xl bg-[#FF5A1F] text-white grid place-items-center">
                    <Navigation size={18} />
                  </span>
                  <span className="font-mono-tech text-[11px] px-2.5 py-1 rounded-full bg-white border border-[rgba(17,18,20,0.09)] text-[#4D515A]">
                    BEACHHEAD B &middot; UAV &amp; ROBOTICS
                  </span>
                </div>
                <h3 className="font-display font-bold text-xl text-[#111214]">
                  Autonomous Drones &amp; Agri/Field Robotics
                </h3>
                <p className="text-sm text-[#4D515A] leading-relaxed">
                  Designed for spotty 4G/5G/satellite <code className="font-mono-tech text-xs">wwan0</code>{' '}
                  links. Ships 14.2 MB <code className="font-mono-tech text-xs">bsdiff4</code> LoRA
                  patches instead of 2.5 GB base weights, pauses heavy raw uploads until docked on
                  Wi-Fi, and prevents mid-flight memory panics.
                </p>
              </div>
              <div className="flex items-center justify-between pt-4 border-t border-[rgba(17,18,20,0.08)]">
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

        {/* Competitor Battlecard (#comparison) */}
        <motion.div
          id="comparison"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55 }}
          className="atelier-frame p-6 sm:p-8 md:p-12 overflow-hidden"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[rgba(17,18,20,0.08)]">
            <div>
              <div className="flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-widest text-[#828690] mb-2">
                <Shield size={13} className="text-[#FF5A1F]" />
                Architecture Matrix
              </div>
              <h2 className="font-display font-bold text-[clamp(1.6rem,3vw,2.25rem)] text-[#111214]">
                Why edge teams migrate from hyperscaler wrappers
              </h2>
            </div>
            <span className="font-mono-tech text-xs text-[#52565F]">
              Measured against public production behavior
            </span>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[rgba(17,18,20,0.12)] font-mono-tech text-[11px] uppercase tracking-wider text-[#828690]">
                  <th className="py-3.5 pr-4">Capability</th>
                  <th className="py-3.5 px-4 bg-[#FAF9F6] text-[#111214] rounded-t-xl border-x border-t border-[rgba(17,18,20,0.08)]">
                    mlopsde.me
                  </th>
                  <th className="py-3.5 px-4">AWS SAGEMAKER EDGE</th>
                  <th className="py-3.5 px-4">EDGE IMPULSE</th>
                  <th className="py-3.5 px-4">WEIGHTS &amp; BIASES</th>
                </tr>
              </thead>
              <tbody className="text-[13px] divide-y divide-[rgba(17,18,20,0.07)]">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability} className="hover:bg-[#FAF9F6]/60 transition-colors">
                    <td className="py-4 pr-4 font-semibold text-[#111214]">{row.capability}</td>
                    <td className="py-4 px-4 bg-[#FAF9F6] border-x border-[rgba(17,18,20,0.08)] font-medium text-[#111214]">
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
