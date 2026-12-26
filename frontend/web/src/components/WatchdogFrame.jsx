import React, { useState } from 'react';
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
    <section id="watchdog" className="band-stone py-20 md:py-28 border-b border-[rgba(17,18,20,0.09)]">
      <div className="max-w-[1320px] mx-auto px-5 md:px-10">
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start"
        >
          {/* Left Open Narrative + Hairline Fleet Rows */}
          <div className="lg:col-span-6 space-y-6">
            <div>
              <div className="kicker-index mb-3">
                Memory &amp; Thermal Watchdog
              </div>
              <h2 className="font-display font-medium text-[clamp(1.8rem,2.8vw,2.45rem)] leading-[1.06] tracking-[-0.03em] text-[#111214]">
                Throttle inference before unified memory locks.
              </h2>
              <p className="mt-4 text-[15.5px] text-[#4D515A] leading-relaxed max-w-[540px]">
                On unified-memory SoCs, runaway weights starve Linux page cache and freeze the board. The Go agent reduces concurrency to{' '}
                <code className="font-mono-tech text-xs bg-white px-1.5 py-0.5 rounded">batch_size = 1</code>{' '}
                above 80% RAM or 78&deg;C, falling back to the prior signed slot if thermal pressure persists.
              </p>
            </div>

            {/* Clean Hairline Fleet List */}
            <div className="pt-2">
              <div className="flex items-center justify-between font-mono-tech text-[10px] tracking-wider text-[#565A63] pb-2 border-b border-black/10">
                <span>ACTIVE HARDWARE NODES</span>
                <span>{devices.length} CONNECTED</span>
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
          <div className="lg:col-span-6 bg-white rounded-[8px] border border-[rgba(17,18,20,0.09)] p-6 md:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[rgba(17,18,20,0.09)]">
              <div className="flex items-center gap-2 font-mono-tech text-xs font-medium text-[#111214]">
                <Activity size={14} className="text-[#C2410C]" />
                LIVE WATCHDOG EVALUATOR
              </div>
              <span
                className={`px-2.5 py-1 rounded-[5px] font-mono-tech text-[10px] font-medium ${currentBadge.bg} ${currentBadge.ink}`}
              >
                {currentBadge.label}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Healthy (62% / 58°C)', ram: 62.4, temp: 58.2, kl: 0.04 },
                { label: 'Degrade (84% / 79°C)', ram: 83.6, temp: 79.4, kl: 0.14 },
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
                  className="seg-inline px-3 h-8 rounded-[6px] bg-[#F5F4F0] hover:bg-[#EAE8E3] border border-[rgba(17,18,20,0.09)] font-mono-tech text-[11px] text-[#111214] cursor-pointer transition-colors"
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
                  aria-label="Unified Memory Pressure percentage"
                  min="40"
                  max="96"
                  step="0.5"
                  value={ramPct}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setRamPct(val);
                    pushUpdate(val, tempC, klScore);
                  }}
                  className="studio-slider"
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
                  aria-label="SoC Die Temperature in Celsius"
                  min="42"
                  max="92"
                  step="0.5"
                  value={tempC}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setTempC(val);
                    pushUpdate(ramPct, val, klScore);
                  }}
                  className="studio-slider"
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
                  aria-label="Optical Sensor KL Divergence"
                  min="0.01"
                  max="0.75"
                  step="0.01"
                  value={klScore}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setKlScore(val);
                    pushUpdate(ramPct, tempC, val);
                  }}
                  className="studio-slider"
                />
              </div>
            </div>

            <div className="rounded-[6px] bg-[#FAF9F6] border border-[rgba(17,18,20,0.09)] text-[#111214] p-5 font-mono-tech text-xs space-y-2.5">
              <div className="flex justify-between text-[#565A63] text-[10px]">
                <span>WATCHDOG DECISION STATE</span>
                <span>{evalResp.signature_verified}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[auto_minmax(0,1fr)_auto] gap-3 sm:gap-5 pt-1 border-t border-black/8">
                <div>
                  <div className="text-[#565A63] text-[10px]">BATCH SIZE</div>
                  <div className="text-lg font-bold text-[#B9380D] pt-0.5">
                    {evalResp.recommended_batch_size}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[#565A63] text-[10px]">ACTION</div>
                  <div className="text-xs font-semibold text-[#111214] break-words leading-snug pt-1">
                    {evalResp.degrade_action}
                  </div>
                </div>
                <div>
                  <div className="text-[#565A63] text-[10px]">ROLLBACK</div>
                  <div className="text-lg font-bold text-[#135D33] pt-0.5 whitespace-nowrap">
                    {evalResp.rollback_triggered ? `${evalResp.rollback_ms}ms` : 'Standby'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
