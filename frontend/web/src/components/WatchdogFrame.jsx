import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, Cpu, RotateCcw, Thermometer } from 'lucide-react';
import { evaluateWatchdogStep } from '../lib/api';

export function WatchdogFrame({ preview }) {
  const [ramPct, setRamPct] = useState(83.6);
  const [tempC, setTempC] = useState(79.4);
  const [klScore, setKlScore] = useState(0.14);
  const [evalResp, setEvalResp] = useState({
    zone: 'degraded_throttle',
    recommended_batch_size: 1,
    degrade_action: 'reduce_batch_size',
    rollback_triggered: false,
    rollback_ms: 0,
    signature_verified: 'Ed25519 (mlops-ctrl-v1)',
  });

  const pushUpdate = async (nextRam, nextTemp, nextKl) => {
    try {
      const resp = await evaluateWatchdogStep({
        ram_pct: nextRam,
        temp_c: nextTemp,
        kl_score: nextKl,
      });
      setEvalResp(resp);
    } catch {
      // Keep UI responsive even during offline inspection
    }
  };

  const devices = preview?.devices || [];

  const zoneColors = {
    nominal: { bg: 'bg-[#DFF3E4]', ink: 'text-[#135D33]', label: 'NOMINAL · BATCH = 4' },
    degraded_throttle: {
      bg: 'bg-[#FEF1D8]',
      ink: 'text-[#8C4706]',
      label: 'GRACEFUL THROTTLE · BATCH = 1',
    },
    critical_rollback: {
      bg: 'bg-[#FDE2DD]',
      ink: 'text-[#A8200D]',
      label: 'ATOMIC 294ms A/B ROLLBACK',
    },
  };
  const currentBadge = zoneColors[evalResp.zone] || zoneColors.nominal;

  return (
    <section id="watchdog" className="py-10 px-4 md:px-8">
      <div className="max-w-[1260px] mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55 }}
          className="atelier-frame p-6 sm:p-8 md:p-12"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left Narrative + Live Fleet Telemetry Table */}
            <div className="lg:col-span-6 space-y-6">
              <div>
                <div className="flex items-center gap-3 mb-3">
                  <span className="font-mono-tech text-xs font-semibold text-[#FF5A1F]">
                    [ 03 / 06 ]
                  </span>
                  <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#828690]">
                    Shared-Memory &amp; Thermal Watchdog
                  </span>
                </div>
                <h2 className="font-display font-bold text-[clamp(1.85rem,3.3vw,2.65rem)] leading-[1.08] text-[#111214]">
                  Step down batch sizes{' '}
                  <span className="font-serif-accent text-[clamp(2rem,3.5vw,2.9rem)]">before</span>{' '}
                  the kernel locks up.
                </h2>
                <p className="mt-3 text-[15px] text-[#4D515A] leading-relaxed">
                  On unified-memory SoCs like NVIDIA Jetson Orin and Rockchip RK3588, an inference
                  leak freezes the OS permanently. Our &lt;8 MB Go daemon steps inference down to{' '}
                  <code className="font-mono-tech text-xs bg-[#EAE8E1] px-1.5 py-0.5 rounded">
                    batch_size = 1
                  </code>{' '}
                  at 80% RAM or 78&deg;C, and triggers an atomic symlink rollback in 294ms before OOM
                  kill occurs.
                </p>
              </div>

              {/* Real DB Sandbox Fleet Nodes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-mono-tech text-[#828690]">
                  <span>LIVE FLEET SNAPSHOT · GET /v1/public/preview</span>
                  <span>{devices.length} NODES</span>
                </div>

                <div className="space-y-2">
                  {[...devices]
                    .sort((a, b) => Number(Boolean(b.metadata?.degraded)) - Number(Boolean(a.metadata?.degraded)))
                    .slice(0, 4)
                    .map((d) => {
                    const m = d.metadata || {};
                    const isDegraded = Boolean(m.degraded);
                    return (
                      <div
                        key={d.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl bg-[#FAF9F6] border border-[rgba(17,18,20,0.08)]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isDegraded ? 'bg-[#FF5A1F]' : 'bg-[#15803D]'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="font-mono-tech text-xs font-semibold text-[#111214] truncate">
                              {d.id}
                            </div>
                            <div className="text-[11px] text-[#52565F]">
                              {d.hw_class} &middot; {d.model_name}:{d.model_tag}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 font-mono-tech text-[11px]">
                          <span className="text-[#4D515A]">
                            RAM {m.ram_pct ?? 55}% &middot; {m.temp_c ?? 54}&deg;C
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md font-semibold ${
                              isDegraded
                                ? 'bg-[#FEF1D8] text-[#8C4706]'
                                : 'bg-[#DFF3E4] text-[#135D33]'
                            }`}
                          >
                            batch={m.batch_size ?? 4}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Interactive Watchdog Evaluation Card */}
            <div className="lg:col-span-6 atelier-subcard p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[rgba(17,18,20,0.08)]">
                <div className="flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
                  <Activity size={14} className="text-[#FF5A1F]" />
                  CGROUP + THERMAL SIMULATOR
                </div>
                <span className={`px-2.5 py-1 rounded-full font-mono-tech text-[10px] font-bold ${currentBadge.bg} ${currentBadge.ink}`}>
                  {currentBadge.label}
                </span>
              </div>

              {/* Preset Scenarios */}
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Healthy (62% / 58°C)', ram: 62.4, temp: 58.2, kl: 0.04 },
                  { label: 'Degrade Zone (84% / 79°C)', ram: 83.6, temp: 79.4, kl: 0.14 },
                  { label: 'Critical OOM (93% / 87°C)', ram: 93.2, temp: 87.0, kl: 0.52 },
                ].map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      setRamPct(s.ram);
                      setTempC(s.temp);
                      setKlScore(s.kl);
                      pushUpdate(s.ram, s.temp, s.kl);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[rgba(17,18,20,0.1)] hover:border-[#111214] font-mono-tech text-[11px] text-[#111214] cursor-pointer transition-colors"
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Interactive Sliders */}
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between font-mono-tech text-xs mb-1.5">
                    <span className="flex items-center gap-1.5 text-[#4D515A]">
                      <Cpu size={13} /> Unified Memory Pressure
                    </span>
                    <span className="font-bold text-[#111214]">{ramPct.toFixed(1)}%</span>
                  </div>
                  <input
                    type="range"
                    min="40"
                    max="96"
                    step="0.5"
                    value={ramPct}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setRamPct(val);
                      pushUpdate(val, tempC, klScore);
                    }}
                    className="w-full accent-[#FF5A1F] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono-tech text-xs mb-1.5">
                    <span className="flex items-center gap-1.5 text-[#4D515A]">
                      <Thermometer size={13} /> SoC Die Temperature
                    </span>
                    <span className="font-bold text-[#111214]">{tempC.toFixed(1)}&deg;C</span>
                  </div>
                  <input
                    type="range"
                    min="42"
                    max="92"
                    step="0.5"
                    value={tempC}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setTempC(val);
                      pushUpdate(ramPct, val, klScore);
                    }}
                    className="w-full accent-[#FF5A1F] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono-tech text-xs mb-1.5">
                    <span className="flex items-center gap-1.5 text-[#4D515A]">
                      <RotateCcw size={13} /> Optical Sensor KL Divergence
                    </span>
                    <span className="font-bold text-[#111214]">{klScore.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.01"
                    max="0.75"
                    step="0.01"
                    value={klScore}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setKlScore(val);
                      pushUpdate(ramPct, tempC, val);
                    }}
                    className="w-full accent-[#111214] cursor-pointer"
                  />
                </div>
              </div>

              {/* Live Backend Response Card */}
              <div className="rounded-xl bg-[#111214] text-white p-4 font-mono-tech text-xs space-y-2">
                <div className="flex justify-between text-white/60 text-[10px]">
                  <span>POST /v1/public/watchdog-step</span>
                  <span>{evalResp.signature_verified}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <div className="text-white/50 text-[10px]">BATCH SIZE</div>
                    <div className="text-base font-bold text-[#FF5A1F]">
                      {evalResp.recommended_batch_size}
                    </div>
                  </div>
                  <div>
                    <div className="text-white/50 text-[10px]">ACTION</div>
                    <div className="text-xs font-semibold truncate pt-1">
                      {evalResp.degrade_action}
                    </div>
                  </div>
                  <div>
                    <div className="text-white/50 text-[10px]">ROLLBACK</div>
                    <div className="text-base font-bold text-[#4ADE80]">
                      {evalResp.rollback_triggered ? `${evalResp.rollback_ms}ms` : 'Standby'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
