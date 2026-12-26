import React, { useState } from 'react';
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
  const savedMonthly = Math.max(0, Math.round(Number(naiveGb) * 8) - Math.round(Number(deltaGb) * 8));

  return (
    <main>
      <section className="band-stone pt-28 pb-16 border-b border-[rgba(17,18,20,0.09)]">
        <div className="max-w-[1320px] mx-auto px-5 md:px-10">
          <div className="kicker-index mb-3">
            Verified Runtime Latency &amp; Cellular Delta ROI
          </div>
          <h1 className="hero-h font-display font-medium text-[clamp(2.25rem,3.6vw,3.1rem)] leading-[1.04] tracking-[-0.032em] text-[#111214]">
            Measured latency across six hardware targets.
          </h1>
          <p className="mt-4 text-[15.5px] text-[#4D515A] max-w-[660px]">
            Benchmarks compare full model pulls against Ed25519-signed{' '}
            <code className="font-mono-tech text-xs">bsdiff4</code> deltas across cellular/satellite
            drones and conveyor cameras.
          </p>

          <div className="mt-10 rounded-[8px] bg-white border border-[rgba(17,18,20,0.09)] p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
                <Gauge size={14} className="text-[#FF5A1F]" /> Cellular / Satellite OTA Estimator
              </div>
              <div>
                <div className="flex justify-between font-mono-tech text-xs mb-1.5">
                  <span>Fleet Device Count</span>
                  <span className="font-bold">{fleetNodes} devices</span>
                </div>
                <input
                  type="range"
                  aria-label="Fleet Device Count"
                  min="5"
                  max="500"
                  step="5"
                  value={fleetNodes}
                  onChange={(e) => setFleetNodes(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>
              <div>
                <div className="flex justify-between font-mono-tech text-xs mb-1.5">
                  <span>Monthly LoRA / Model Iterations</span>
                  <span className="font-bold">{deploysPerMonth} updates/mo</span>
                </div>
                <input
                  type="range"
                  aria-label="Monthly LoRA or model iterations"
                  min="1"
                  max="30"
                  value={deploysPerMonth}
                  onChange={(e) => setDeploysPerMonth(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>
              <div>
                <div className="flex justify-between font-mono-tech text-xs mb-1.5">
                  <span>Unpatched Artifact Weight Size</span>
                  <span className="font-bold">{modelMb} MB</span>
                </div>
                <input
                  type="range"
                  aria-label="Unpatched artifact weight size in megabytes"
                  min="25"
                  max="4096"
                  step="25"
                  value={modelMb}
                  onChange={(e) => setModelMb(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="rounded-[6px] bg-[#FAF9F6] border border-[rgba(17,18,20,0.09)] p-5">
                <div className="font-mono-tech text-[10px] uppercase text-[#565A63]">Delta Egress / Mo</div>
                <div className="font-display font-medium text-2xl text-[#111214] mt-1 tabular-nums">{deltaGb} GB</div>
                <div className="font-mono-tech text-[11px] text-[#565A63] mt-0.5">vs {naiveGb} GB naive</div>
              </div>
              <div className="rounded-[6px] bg-[#FAF9F6] border border-[rgba(17,18,20,0.09)] p-5">
                <div className="font-mono-tech text-[10px] uppercase text-[#565A63]">Est. Cellular Saved</div>
                <div className="font-display font-medium text-2xl text-[#135D33] mt-1 tabular-nums">
                  ${savedMonthly.toLocaleString()}
                </div>
                <div className="font-mono-tech text-[11px] text-[#565A63] mt-0.5">per month (at $8/GB cellular WAN)</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="band-white py-16">
        <div
          className="max-w-[1320px] mx-auto px-5 md:px-10"
        >
          <div className="overflow-x-auto rounded-[8px] border border-[rgba(17,18,20,0.09)] bg-white">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-black/12 font-mono-tech text-[11px] uppercase tracking-wider text-[#52565F] bg-[#FAF9F6]">
                  <th className="py-3.5 px-4 sticky left-0 z-10 bg-[#FAF9F6] border-r border-black/8">Target Hardware</th>
                  <th className="py-3.5 px-4">Execution Engine</th>
                  <th className="py-3.5 px-4">Latency</th>
                  <th className="py-3.5 px-4">Throughput</th>
                  <th className="py-3.5 px-4">TDP</th>
                  <th className="py-3.5 px-4">Delta Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/8 text-sm">
                {BENCHMARK_ROWS.map((row) => (
                  <tr key={row.hw}>
                    <td className="py-4 px-4 font-semibold text-[#111214] sticky left-0 z-10 bg-white border-r border-black/8 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <Cpu size={14} className="text-[#FF5A1F] shrink-0" />
                        <span>{row.hw}</span>
                      </span>
                    </td>
                    <td className="py-4 px-4 font-mono-tech text-xs text-[#4D515A] whitespace-nowrap">{row.runtime}</td>
                    <td className="py-4 px-4 font-mono-tech text-xs font-bold text-[#111214] whitespace-nowrap">{row.latency}</td>
                    <td className="py-4 px-4 font-mono-tech text-xs text-[#135D33] whitespace-nowrap">{row.fps}</td>
                    <td className="py-4 px-4 font-mono-tech text-xs text-[#52565F] whitespace-nowrap">{row.power}</td>
                    <td className="py-4 px-4 font-mono-tech text-xs font-semibold text-[#223B7C] whitespace-nowrap">
                      {row.deltaSave}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>
  );
}
