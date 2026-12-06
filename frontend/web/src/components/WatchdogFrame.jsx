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
      // Keep interactive response responsive
    }
  };

  const devices = preview?.devices || [];
  const sortedDevices = [...devices]
    .sort((a, b) => Number(Boolean(b.metadata?.degraded)) - Number(Boolean(a.metadata?.degraded)))
    .slice(0, 4);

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
    <section id="watchdog" className="band-stone py-20 md:py-28">
      <div className="max-w-[1340px] mx-auto px-5 md:px-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.5 }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start"
        >
          {/* Left Open Narrative + Hairline Fleet Rows */}
          <div className="lg:col-span-6 space-y-6">
            <div>
              <div className="flex items-center gap-3 font-mono-tech text-[11px] tracking-[0.08em] text-[#7C808B] mb-3">
                <span className="text-[#FF5A1F] font-semibold">[ 3 / 6 ]</span>
                <span>SHARED-MEMORY &amp; THERMAL WATCHDOG</span>
              </div>
              <h2 className="font-display font-bold text-[clamp(2rem,3.5vw,2.9rem)] leading-[1.06] text-[#111214]">
                Step down batch sizes{' '}
                <span className="font-serif-accent text-[clamp(2.2rem,3.8vw,3.15rem)]">before</span>{' '}
                the SoC locks up.
              </h2>
              <p className="mt-4 text-[15.5px] text-[#4D515A] leading-relaxed max-w-[540px]">
                On unified-memory boards (Jetson Orin, Rockchip RK3588), runaway models crash the
                entire OS. Our &lt;8 MB Go daemon drops to{' '}
                <code className="font-mono-tech text-xs bg-white px-1.5 py-0.5 rounded">batch_size = 1</code>{' '}
                at 80% RAM / 78&deg;C, and triggers an atomic Ed25519 rollback in 294ms before OOM
                panics occur.
              </p>
            </div>

            {/* Clean Hairline Fleet List (Zero Stacked Boxes) */}
            <div className="pt-2">
              <div className="flex items-center justify-between font-mono-tech text-[10px] tracking-wider text-[#7C808B] pb-2 border-b border-black/10">
                <span>LIVE FLEET SNAPSHOT &middot; GET /v1/public/preview</span>
                <span>{devices.length} NODES</span>
              </div>

              <div className="divide-y divide-black/10">
                {sortedDevices.map((d) => {
                  const m = d.metadata || {};
                  const isDegraded = Boolean(m.degraded);
                  return (
                    <div
                      key={d.id}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isDegraded ? 'bg-[#FF5A1F]' : 'bg-[#15803D]'
                          }`}
                        />
                        <div>
                          <div className="font-mono-tech text-xs font-semibold text-[#111214]">
                            {d.id}
                          </div>
                          <div className="text-[11px] text-[#52565F]">
                            {d.hw_class} &middot; {d.model_name}:{d.model_tag}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 font-mono-tech text-xs">
                        <span className="text-[#4D515A]">
                          {m.ram_pct ?? 55}% RAM &middot; {m.temp_c ?? 54}&deg;C
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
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

          {/* Right Crisp Industrial Controller Panel */}
          <div className="lg:col-span-6 bg-white rounded-3xl p-7 md:p-9 space-y-6 shadow-[0_24px_60px_-28px_rgba(17,18,20,0.08)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-black/8">
              <div className="flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
                <Activity size={14} className="text-[#FF5A1F]" />
                LIVE WATCHDOG EVALUATOR
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-mono-tech text-[10px] font-bold ${currentBadge.bg} ${currentBadge.ink}`}
              >
                {currentBadge.label}
              </span>
            </div>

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
                  className="px-3 py-1.5 rounded-lg bg-[#F4F3EE] hover:bg-[#E7E5DE] font-mono-tech text-[11px] text-[#111214] cursor-pointer transition-colors"
                >
                  {s.label}
                </button>
              ))}
            </div>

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

            <div className="rounded-2xl bg-[#111214] text-white p-5 font-mono-tech text-xs space-y-2.5">
              <div className="flex justify-between text-white/55 text-[10px]">
                <span>POST /v1/public/watchdog-step</span>
                <span>{evalResp.signature_verified}</span>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-1">
                <div>
                  <div className="text-white/50 text-[10px]">BATCH SIZE</div>
                  <div className="text-lg font-bold text-[#FF5A1F]">
                    {evalResp.recommended_batch_size}
                  </div>
                </div>
                <div>
                  <div className="text-white/50 text-[10px]">ACTION</div>
                  <div className="text-xs font-semibold truncate pt-1.5">
                    {evalResp.degrade_action}
                  </div>
                </div>
                <div>
                  <div className="text-white/50 text-[10px]">ROLLBACK</div>
                  <div className="text-lg font-bold text-[#4ADE80]">
                    {evalResp.rollback_triggered ? `${evalResp.rollback_ms}ms` : 'Standby'}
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
