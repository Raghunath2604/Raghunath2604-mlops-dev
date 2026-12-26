import React, { useState } from 'react';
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
      const resp = await evaluateWatchdogStep({ ram_pct: nextRam, temp_c: nextTemp, kl_score: nextKl });
      setEvalResp(resp);
    } catch {
      // Keep UI responsive
    }
  };

  const devices = preview?.devices || [];
  const sortedDevices = [...devices]
    .sort((a, b) => Number(Boolean(b.metadata?.degraded)) - Number(Boolean(a.metadata?.degraded)))
    .slice(0, 4);

  const zoneMeta = {
    nominal: { bg: 'bg-[#ECFDF5] border-[#A7F3D0]', ink: 'text-[#047857]', label: 'Nominal · batch=4' },
    degraded_throttle: { bg: 'bg-[#FFFBEB] border-[#FDE68A]', ink: 'text-[#B45309]', label: 'Throttled · batch=1' },
    critical_rollback: { bg: 'bg-[#FEF2F2] border-[#FECACA]', ink: 'text-[#B91C1C]', label: 'Rollback triggered' },
  };
  const badge = zoneMeta[evalResp.zone] || zoneMeta.nominal;

  return (
    <section id="watchdog" className="bg-[#F8F9FA] py-16 md:py-24 border-b border-[#E2E8F0]">
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2.5">
            <h2 className="font-semibold text-[clamp(1.6rem,2.5vw,2.05rem)] leading-[1.15] tracking-[-0.025em] text-[#0F172A]">
              Memory and thermal watchdog
            </h2>
            <p className="text-[15.5px] text-[#475569] leading-[1.6]">
              Unified-memory boards freeze completely when a model eats Linux page cache. Above 80%
              RAM or 78°C, the daemon drops concurrency to{' '}
              <code className="font-mono-tech text-[13px] bg-white border border-[#E2E8F0] px-1.5 py-0.5 rounded-[4px]">batch_size=1</code>.
              If pressure persists, it swaps the symlink back to the previous signed slot locally.
            </p>
          </div>

          <div className="rounded-[8px] border border-[#E2E8F0] bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F8F9FA] border-b border-[#E2E8F0] flex items-center justify-between text-[12px] text-[#475569]">
              <span className="font-medium text-[#0F172A]">Active sandbox nodes</span>
              <span className="font-mono-tech text-[11px]">{devices.length} connected</span>
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {sortedDevices.map((d) => {
                const m = d.metadata || {};
                const isDegraded = Boolean(m.degraded);
                return (
                  <div key={d.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${isDegraded ? 'bg-[#B45309]' : 'bg-[#047857]'}`} />
                      <div>
                        <div className="font-mono-tech text-[12px] font-medium text-[#0F172A]">{d.id}</div>
                        <div className="text-[11.5px] text-[#64748B]">{d.hw_class} · {d.model_name}:{d.model_tag}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 font-mono-tech text-[11.5px]">
                      <span className="text-[#475569]">{m.ram_pct ?? 55}% · {m.temp_c ?? 54}°C</span>
                      <span className={`px-2 py-0.5 rounded-[4px] border text-[11px] ${isDegraded ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]' : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'}`}>
                        batch={m.batch_size ?? 4}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-[8px] border border-[#E2E8F0] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
            <h3 className="font-semibold text-[15px] text-[#0F172A]">Test watchdog thresholds</h3>
            <span className={`px-2.5 py-0.5 rounded-[4px] border font-mono-tech text-[11px] font-medium ${badge.bg} ${badge.ink}`}>
              {badge.label}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Nominal (62% / 58°C)', ram: 62.4, temp: 58.2, kl: 0.04 },
              { label: 'Throttle (84% / 79°C)', ram: 83.6, temp: 79.4, kl: 0.14 },
              { label: 'OOM breach (93% / 87°C)', ram: 93.2, temp: 87.0, kl: 0.52 },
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
                className="seg-inline px-2.5 h-8 rounded-[6px] bg-[#F8F9FA] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[11.5px] font-mono-tech text-[#0F172A] cursor-pointer"
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="space-y-4 text-[12.5px]">
            <div>
              <div className="flex justify-between mb-1.5">
                <span className="text-[#475569]">Unified memory usage</span>
                <span className="font-mono-tech font-medium text-[#0F172A]">{ramPct.toFixed(1)}%</span>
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
              <div className="flex justify-between mb-1.5">
                <span className="text-[#475569]">SoC die temperature</span>
                <span className="font-mono-tech font-medium text-[#0F172A]">{tempC.toFixed(1)}°C</span>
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
              <div className="flex justify-between mb-1.5">
                <span className="text-[#475569]">Output KL divergence</span>
                <span className="font-mono-tech font-medium text-[#0F172A]">{klScore.toFixed(2)}</span>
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

          <div className="rounded-[6px] bg-[#0F172A] text-slate-200 p-4 font-mono-tech text-[11.5px] grid grid-cols-3 gap-4">
            <div>
              <div className="text-slate-400 text-[10.5px]">batch_size</div>
              <div className="text-white font-semibold mt-0.5 text-[15px]">{evalResp.recommended_batch_size}</div>
            </div>
            <div className="min-w-0">
              <div className="text-slate-400 text-[10.5px]">action</div>
              <div className="text-sky-300 mt-0.5 break-words">{evalResp.degrade_action}</div>
            </div>
            <div>
              <div className="text-slate-400 text-[10.5px]">rollback</div>
              <div className="text-emerald-400 font-semibold mt-0.5 text-[15px] whitespace-nowrap">
                {evalResp.rollback_triggered ? `${evalResp.rollback_ms}ms` : 'standby'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
