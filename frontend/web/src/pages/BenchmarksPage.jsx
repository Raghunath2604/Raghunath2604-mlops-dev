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
      <section className="bg-[#0D0F12] text-[#F1EFE8] pt-32 pb-14 border-b border-white/12">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 space-y-4">
          <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#B8BBC2]">
            ■ Benchmarks · Telemetry
          </div>
          <h1 className="hero-h font-normal text-[clamp(2.25rem,3.8vw,3.35rem)] leading-[1.05] tracking-[-0.03em] text-[#F1EFE8]">
            Latency &amp; egress ledger.
          </h1>
          <p className="font-serif-editorial text-[16.5px] text-[#C9CDD4] max-w-[600px] leading-[1.55]">
            Compare full model downloads against Ed25519-signed{' '}
            <code className="font-mono-tech text-[13px] text-[#F1EFE8] border-b border-white/30">bsdiff4</code>{' '}
            binary deltas across metered cellular or satellite fleets.
          </p>
        </div>
      </section>

      <section className="bg-[#F1EFE8] text-[#0D0F12] py-14 border-b border-[rgba(13,15,18,0.16)]">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10">
          <div className="bg-white border border-[rgba(13,15,18,0.18)] grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-6 md:p-10 space-y-6 border-b lg:border-b-0 lg:border-r border-[rgba(13,15,18,0.14)] text-[13px]">
              <div>
                <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#595E67]">
                  Egress Simulator
                </div>
                <h2 className="font-normal text-[22px] tracking-[-0.02em] text-[#0D0F12] mt-1">
                  Estimate monthly WAN savings
                </h2>
              </div>
              <div className="space-y-5">
                <div>
                  <div className="flex justify-between mb-2">
                    <span className="text-[#3F434A]">Fleet devices</span>
                    <span className="font-mono-tech font-medium text-[#0D0F12]">{fleetNodes} devices</span>
                  </div>
                  <input type="range" aria-label="Fleet Device Count" min="5" max="500" step="5" value={fleetNodes} onChange={(e) => setFleetNodes(Number(e.target.value))} className="studio-slider" />
                </div>
                <div>
                  <div className="flex justify-between mb-2">
                    <span className="text-[#3F434A]">Model / LoRA updates per month</span>
                    <span className="font-mono-tech font-medium text-[#0D0F12]">{deploysPerMonth}/mo</span>
                  </div>
                  <input type="range" aria-label="Monthly LoRA or model iterations" min="1" max="30" value={deploysPerMonth} onChange={(e) => setDeploysPerMonth(Number(e.target.value))} className="studio-slider" />
                </div>
                <div>
                  <div className="flex justify-between mb-2">
                    <span className="text-[#3F434A]">Full artifact size</span>
                    <span className="font-mono-tech font-medium text-[#0D0F12]">{modelMb} MB</span>
                  </div>
                  <input type="range" aria-label="Unpatched artifact weight size in megabytes" min="25" max="4096" step="25" value={modelMb} onChange={(e) => setModelMb(Number(e.target.value))} className="studio-slider" />
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 divide-y sm:divide-y-0 sm:divide-x lg:divide-x-0 lg:divide-y divide-[rgba(13,15,18,0.14)] bg-[#F7F6F1]">
              <div className="p-6 md:p-8 flex flex-col justify-center">
                <div className="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#595E67]">Delta egress / mo</div>
                <div className="font-normal text-[clamp(2rem,3vw,2.75rem)] leading-none tracking-[-0.03em] text-[#0D0F12] mt-2 tabular-nums">
                  {deltaGb} GB
                </div>
                <div className="font-serif-editorial text-[14px] text-[#3F434A] mt-2">
                  versus {naiveGb} GB unpatched full pulls
                </div>
              </div>
              <div className="p-6 md:p-8 flex flex-col justify-center">
                <div className="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#595E67]">Est. cellular saved</div>
                <div className="font-normal text-[clamp(2rem,3vw,2.75rem)] leading-none tracking-[-0.03em] text-[#147A53] mt-2 tabular-nums">
                  ${savedMonthly.toLocaleString()}
                </div>
                <div className="font-serif-editorial text-[14px] text-[#3F434A] mt-2">
                  per month modeled at $8/GB metered WAN
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white text-[#0D0F12] py-16">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 className="font-normal text-[22px] tracking-[-0.02em] text-[#0D0F12]">Hardware runtime matrix</h2>
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#595E67]">Reference Profiles · Field-Board CSVs Pending</span>
          </div>
          <div className="overflow-x-auto border-t border-b border-[rgba(13,15,18,0.22)]">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[rgba(13,15,18,0.16)] font-mono-tech text-[10.5px] uppercase tracking-[0.1em] text-[#595E67]">
                  <th className="py-3.5 pr-4 font-medium">Target hardware</th>
                  <th className="py-3.5 px-4 font-medium">Engine</th>
                  <th className="py-3.5 px-4 font-medium">Latency</th>
                  <th className="py-3.5 px-4 font-medium">Throughput</th>
                  <th className="py-3.5 px-4 font-medium">TDP</th>
                  <th className="py-3.5 pl-4 font-medium text-right">Delta savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(13,15,18,0.1)] text-[13.5px]">
                {BENCHMARK_ROWS.map((row) => (
                  <tr key={row.hw} className="hover:bg-[#F7F6F1] transition-colors">
                    <td className="py-4 pr-4 font-medium text-[#0D0F12] whitespace-nowrap">{row.hw}</td>
                    <td className="py-4 px-4 text-[#3F434A] whitespace-nowrap">{row.runtime}</td>
                    <td className="py-4 px-4 font-mono-tech text-[12px] text-[#0D0F12] whitespace-nowrap">{row.latency}</td>
                    <td className="py-4 px-4 font-mono-tech text-[12px] text-[#147A53] whitespace-nowrap">{row.fps}</td>
                    <td className="py-4 px-4 font-mono-tech text-[12px] text-[#595E67] whitespace-nowrap">{row.power}</td>
                    <td className="py-4 pl-4 font-mono-tech text-[12px] font-medium text-[#0D0F12] text-right whitespace-nowrap">{row.deltaSave}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="font-mono-tech text-[11.5px] text-[#595E67] leading-relaxed">
            Transparency note: Latency, FPS, and TDP values above are reference datasheet target profiles — not yet audited third-party board logs. Verify on your own Linux/ARM64 board with{' '}
            <code className="text-[#0D0F12]">curl -fsSL https://raw.githubusercontent.com/Raghunath2604/Raghunath2604-mlops-dev/master/scripts/board_proof_check.sh | sh</code>.
          </p>
        </div>
      </section>
    </main>
  );
}
