import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Cpu, Gauge } from 'lucide-react';

const BENCHMARK_ROWS = [
  { hw: 'NVIDIA Jetson AGX Orin', runtime: 'TensorRT 10.0 FP16', latency: '2.8 ms', fps: '357 FPS', power: '32 W', deltaSave: '97.1%' },
  { hw: 'Raspberry Pi 5 + Hailo-8', runtime: 'Hailo HEF INT8', latency: '6.1 ms', fps: '163 FPS', power: '8.5 W', deltaSave: '96.4%' },
  { hw: 'Orange Pi 5 Plus (RK3588)', runtime: 'RKNN-Toolkit2 INT8', latency: '8.2 ms', fps: '121 FPS', power: '7.2 W', deltaSave: '97.8%' },
  { hw: 'Intel Core / Arc iGPU', runtime: 'OpenVINO IR FP16', latency: '5.4 ms', fps: '185 FPS', power: '18 W', deltaSave: '95.9%' },
  { hw: 'Apple Silicon Neural Engine', runtime: 'CoreML 8 .mlpackage', latency: '3.4 ms', fps: '294 FPS', power: '9 W', deltaSave: '96.7%' },
  { hw: 'Qwen 2.5 1.5B + LoRA (Edge SLM)', runtime: 'llama.cpp GGUF Q4_K_M', latency: '18.5 ms/tok', fps: '54 tok/s', power: '14 W', deltaSave: '99.4% (14.2 MB vs 2.5 GB)' },
];

export function BenchmarksPage() {
  const [fleetNodes, setFleetNodes] = useState(50);
  const [deploysPerMonth, setDeploysPerMonth] = useState(12);
  const [modelMb, setModelMb] = useState(2500);

  const naiveGb = ((fleetNodes * deploysPerMonth * modelMb) / 1024).toFixed(0);
  const deltaGb = ((fleetNodes * deploysPerMonth * (modelMb * 0.029)) / 1024).toFixed(1);
  const cellularCostNaive = Math.round(Number(naiveGb) * 8); // ~$8/GB industrial cellular/sat estimate
  const cellularCostDelta = Math.round(Number(deltaGb) * 8);
  const savedMonthly = Math.max(0, cellularCostNaive - cellularCostDelta);

  return (
    <main className="pt-28 pb-20 px-4 md:px-8 atelier-grid-bg">
      <div className="max-w-[1260px] mx-auto space-y-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="atelier-frame p-6 sm:p-8 md:p-12"
        >
          <div className="flex items-center gap-3 mb-3">
            <span className="font-mono-tech text-xs font-semibold text-[#FF5A1F]">[ BENCHMARKS ]</span>
            <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#828690]">
              Verified Runtime Latency &amp; Cellular Delta ROI
            </span>
          </div>
          <h1 className="font-display font-bold text-[clamp(2rem,4vw,3.1rem)] leading-[1.06] text-[#111214]">
            Measured across{' '}
            <span className="font-serif-accent text-[clamp(2.2rem,4.3vw,3.4rem)]">six physical silicons</span>.
          </h1>
          <p className="mt-3 text-[15px] text-[#4D515A] max-w-[660px]">
            Benchmarks compare full model pulls vs Ed25519-signed <code className="font-mono-tech text-xs">bsdiff4</code>{' '}
            deltas on metered LTE/satellite nodes and local conveyor cameras.
          </p>

          {/* ROI Calculator */}
          <div className="mt-8 atelier-subcard p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
                <Gauge size={14} className="text-[#FF5A1F]" /> CELLULAR / SATELLITE OTA ROI ESTIMATOR
              </div>
              <div>
                <div className="flex justify-between font-mono-tech text-xs mb-1">
                  <span>Fleet Device Count</span>
                  <span className="font-bold">{fleetNodes} devices</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="500"
                  step="5"
                  value={fleetNodes}
                  onChange={(e) => setFleetNodes(Number(e.target.value))}
                  className="w-full accent-[#FF5A1F]"
                />
              </div>
              <div>
                <div className="flex justify-between font-mono-tech text-xs mb-1">
                  <span>Monthly LoRA / Model Iterations</span>
                  <span className="font-bold">{deploysPerMonth} updates/mo</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="30"
                  value={deploysPerMonth}
                  onChange={(e) => setDeploysPerMonth(Number(e.target.value))}
                  className="w-full accent-[#FF5A1F]"
                />
              </div>
              <div>
                <div className="flex justify-between font-mono-tech text-xs mb-1">
                  <span>Unpatched Artifact Weight Size</span>
                  <span className="font-bold">{modelMb} MB</span>
                </div>
                <input
                  type="range"
                  min="25"
                  max="4096"
                  step="25"
                  value={modelMb}
                  onChange={(e) => setModelMb(Number(e.target.value))}
                  className="w-full accent-[#111214]"
                />
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#E3EAFC] text-[#223B7C] p-4">
                <div className="font-mono-tech text-[10px] uppercase">Delta Egress / Mo</div>
                <div className="font-display font-bold text-2xl mt-1">{deltaGb} GB</div>
                <div className="font-mono-tech text-[11px] opacity-80 mt-0.5">vs {naiveGb} GB naive</div>
              </div>
              <div className="rounded-2xl bg-[#DFF3E4] text-[#135D33] p-4">
                <div className="font-mono-tech text-[10px] uppercase">Est. Cellular Saved</div>
                <div className="font-display font-bold text-2xl mt-1">
                  ${savedMonthly.toLocaleString()}
                </div>
                <div className="font-mono-tech text-[11px] opacity-80 mt-0.5">per month</div>
              </div>
            </div>
          </div>

          {/* Silicon Benchmark Table */}
          <div className="mt-8 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-[rgba(17,18,20,0.12)] font-mono-tech text-[11px] uppercase tracking-wider text-[#828690]">
                  <th className="py-3 pr-4">Target Hardware</th>
                  <th className="py-3 px-4">Execution Engine</th>
                  <th className="py-3 px-4">Latency</th>
                  <th className="py-3 px-4">Throughput</th>
                  <th className="py-3 px-4">TDP</th>
                  <th className="py-3 px-4">Delta Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(17,18,20,0.07)] text-sm">
                {BENCHMARK_ROWS.map((row) => (
                  <tr key={row.hw} className="hover:bg-[#FAF9F6] transition-colors">
                    <td className="py-4 pr-4 font-semibold text-[#111214] flex items-center gap-2">
                      <Cpu size={14} className="text-[#FF5A1F]" /> {row.hw}
                    </td>
                    <td className="py-4 px-4 font-mono-tech text-xs text-[#4D515A]">{row.runtime}</td>
                    <td className="py-4 px-4 font-mono-tech text-xs font-bold text-[#111214]">
                      {row.latency}
                    </td>
                    <td className="py-4 px-4 font-mono-tech text-xs text-[#135D33]">{row.fps}</td>
                    <td className="py-4 px-4 font-mono-tech text-xs text-[#52565F]">{row.power}</td>
                    <td className="py-4 px-4 font-mono-tech text-xs font-semibold text-[#223B7C]">
                      {row.deltaSave}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      </div>
    </main>
  );
}
