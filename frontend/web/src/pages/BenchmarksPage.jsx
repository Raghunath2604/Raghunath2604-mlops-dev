import React, { useState } from 'react';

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
      <section className="bg-[#F8F9FA] pt-28 pb-14 border-b border-[#E2E8F0]">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 space-y-8">
          <div className="max-w-[660px] space-y-2.5">
            <h1 className="hero-h font-semibold text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.1] tracking-[-0.03em] text-[#0F172A]">
              Benchmarks and bandwidth calculator
            </h1>
            <p className="text-[15.5px] text-[#475569] leading-[1.6]">
              Compare full model downloads against Ed25519-signed{' '}
              <code className="font-mono-tech text-[13px] bg-white border border-[#E2E8F0] px-1 rounded">bsdiff4</code>{' '}
              binary deltas across metered cellular or satellite fleets.
            </p>
          </div>

          <div className="rounded-[8px] bg-white border border-[#E2E8F0] p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4 text-[13px]">
              <h2 className="font-semibold text-[15px] text-[#0F172A]">Estimate monthly egress savings</h2>
              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-[#475569]">Fleet devices</span>
                  <span className="font-mono-tech font-medium text-[#0F172A]">{fleetNodes} devices</span>
                </div>
                <input type="range" aria-label="Fleet Device Count" min="5" max="500" step="5" value={fleetNodes} onChange={(e) => setFleetNodes(Number(e.target.value))} className="studio-slider" />
              </div>
              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-[#475569]">Model / LoRA updates per month</span>
                  <span className="font-mono-tech font-medium text-[#0F172A]">{deploysPerMonth}/mo</span>
                </div>
                <input type="range" aria-label="Monthly LoRA or model iterations" min="1" max="30" value={deploysPerMonth} onChange={(e) => setDeploysPerMonth(Number(e.target.value))} className="studio-slider" />
              </div>
              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-[#475569]">Full artifact size</span>
                  <span className="font-mono-tech font-medium text-[#0F172A]">{modelMb} MB</span>
                </div>
                <input type="range" aria-label="Unpatched artifact weight size in megabytes" min="25" max="4096" step="25" value={modelMb} onChange={(e) => setModelMb(Number(e.target.value))} className="studio-slider" />
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="rounded-[6px] bg-[#F8F9FA] border border-[#E2E8F0] p-5">
                <div className="text-[12px] text-[#64748B]">Delta egress / mo</div>
                <div className="font-semibold text-2xl text-[#0F172A] mt-1 tabular-nums">{deltaGb} GB</div>
                <div className="text-[11.5px] text-[#64748B] mt-0.5">vs {naiveGb} GB full pull</div>
              </div>
              <div className="rounded-[6px] bg-[#F8F9FA] border border-[#E2E8F0] p-5">
                <div className="text-[12px] text-[#64748B]">Est. cellular saved</div>
                <div className="font-semibold text-2xl text-[#047857] mt-1 tabular-nums">${savedMonthly.toLocaleString()}</div>
                <div className="text-[11.5px] text-[#64748B] mt-0.5">per month at $8/GB WAN</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white py-14">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8">
          <div className="overflow-x-auto rounded-[8px] border border-[#E2E8F0]">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-[#E2E8F0] text-[12px] font-medium text-[#475569]">
                  <th className="py-3.5 px-4">Target hardware</th>
                  <th className="py-3.5 px-4">Engine</th>
                  <th className="py-3.5 px-4">Latency</th>
                  <th className="py-3.5 px-4">Throughput</th>
                  <th className="py-3.5 px-4">TDP</th>
                  <th className="py-3.5 px-4">Delta savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
                {BENCHMARK_ROWS.map((row) => (
                  <tr key={row.hw} className="hover:bg-[#F8F9FA]">
                    <td className="py-3.5 px-4 font-medium text-[#0F172A] whitespace-nowrap">{row.hw}</td>
                    <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">{row.runtime}</td>
                    <td className="py-3.5 px-4 font-mono-tech text-[12px] font-medium text-[#0F172A] whitespace-nowrap">{row.latency}</td>
                    <td className="py-3.5 px-4 font-mono-tech text-[12px] text-[#047857] whitespace-nowrap">{row.fps}</td>
                    <td className="py-3.5 px-4 font-mono-tech text-[12px] text-[#64748B] whitespace-nowrap">{row.power}</td>
                    <td className="py-3.5 px-4 font-mono-tech text-[12px] font-medium text-[#1D4ED8] whitespace-nowrap">{row.deltaSave}</td>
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
