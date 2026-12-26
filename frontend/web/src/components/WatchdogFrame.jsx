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
    try { setEvalResp(await evaluateWatchdogStep({ ram_pct: nextRam, temp_c: nextTemp, kl_score: nextKl })); } catch {}
  };

  const devices = preview?.devices || [];
  const sorted = [...devices].sort((a, b) => Number(Boolean(b.metadata?.degraded)) - Number(Boolean(a.metadata?.degraded))).slice(0, 4);

  return (
    <section id="watchdog" className="bg-[#F1EFE8] text-[#0D0F12] py-20 md:py-24 border-b border-[rgba(13,15,18,0.14)]">
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#595E67]">
              ■ Watchdog &amp; Fault Isolation
            </div>
            <h2 className="font-normal text-[clamp(1.85rem,3vw,2.6rem)] leading-[1.08] tracking-[-0.028em]">
              Thermal protection built into the daemon.
            </h2>
            <p className="font-serif-editorial text-[16px] leading-[1.58] text-[#3F434A] max-w-[500px]">
              Above 80% unified memory or 78°C, inference drops to batch size 1. Sustained breaches
              trigger an atomic symlink revert back to the prior signed slot locally.
            </p>
          </div>

          <div className="border-t border-[rgba(13,15,18,0.2)] divide-y divide-[rgba(13,15,18,0.12)]">
            {sorted.map((d) => {
              const m = d.metadata || {};
              const deg = Boolean(m.degraded);
              return (
                <div key={d.id} className="py-3 flex items-center justify-between gap-3 text-[12.5px]">
                  <div className="min-w-0">
                    <div className="font-mono-tech font-medium text-[#0D0F12] truncate">{d.id}</div>
                    <div className="text-[11.5px] text-[#595E67]">{d.hw_class} · {d.model_name}:{d.model_tag}</div>
                  </div>
                  <div className="font-mono-tech text-[11.5px] shrink-0 flex items-center gap-4">
                    <span className="text-[#3F434A]">{m.ram_pct ?? 55}% · {m.temp_c ?? 54}°C</span>
                    <span className={deg ? 'text-[#9A5B0A] font-medium' : 'text-[#147A53]'}>batch={m.batch_size ?? 4}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 border border-[rgba(13,15,18,0.18)] bg-white p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[rgba(13,15,18,0.14)] font-mono-tech text-[11px] uppercase tracking-[0.1em]">
            <span>Threshold Simulator</span>
            <span className={evalResp.zone === 'critical_rollback' ? 'text-[#A12020]' : evalResp.zone === 'degraded_throttle' ? 'text-[#9A5B0A]' : 'text-[#147A53]'}>
              {evalResp.zone.replace('_', ' ')}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { l: 'Nominal', z: 'nominal', r: 62.4, t: 58.2, k: 0.04 },
              { l: 'Throttle', z: 'degraded_throttle', r: 83.6, t: 79.4, k: 0.14 },
              { l: 'OOM Breach', z: 'critical_rollback', r: 93.2, t: 87.0, k: 0.52 },
            ].map((s) => (
              <button
                key={s.l}
                type="button"
                aria-pressed={evalResp.zone === s.z}
                onClick={() => { setRamPct(s.r); setTempC(s.t); setKlScore(s.k); pushUpdate(s.r, s.t, s.k); }}
                className={`seg-inline px-3 h-8 border font-mono-tech text-[11px] uppercase tracking-[0.06em] cursor-pointer transition-colors ${
                  evalResp.zone === s.z
                    ? 'bg-[#0D0F12] border-[#0D0F12] text-[#F1EFE8]'
                    : 'border-[rgba(13,15,18,0.22)] text-[#0D0F12] hover:border-[#0D0F12]'
                }`}
              >
                {s.l}
              </button>
            ))}
          </div>

          <div className="space-y-5 text-[12.5px]">
            {[
              { lbl: 'Unified memory', val: ramPct, unit: '%', min: 40, max: 96, step: 0.5, fn: (v) => { setRamPct(v); pushUpdate(v, tempC, klScore); } },
              { lbl: 'SoC die temperature', val: tempC, unit: '°C', min: 42, max: 92, step: 0.5, fn: (v) => { setTempC(v); pushUpdate(ramPct, v, klScore); } },
              { lbl: 'KL divergence', val: klScore, unit: '', min: 0.01, max: 0.75, step: 0.01, fn: (v) => { setKlScore(v); pushUpdate(ramPct, tempC, v); } },
            ].map((sl) => (
              <div key={sl.lbl}>
                <div className="flex justify-between mb-2">
                  <span className="text-[#3F434A]">{sl.lbl}</span>
                  <span className="font-mono-tech font-medium text-[#0D0F12]">{sl.step < 0.1 ? sl.val.toFixed(2) : sl.val.toFixed(1)}{sl.unit}</span>
                </div>
                <input type="range" aria-label={sl.lbl} min={sl.min} max={sl.max} step={sl.step} value={sl.val} onChange={(e) => sl.fn(Number(e.target.value))} className="studio-slider" />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[rgba(13,15,18,0.14)] font-mono-tech text-[12px]">
            <div>
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#595E67]">Batch</div>
              <div className="text-[18px] text-[#0D0F12] mt-0.5">{evalResp.recommended_batch_size}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#595E67]">Action</div>
              <div className="text-[12px] text-[#0D0F12] mt-1.5 break-words">{evalResp.degrade_action}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#595E67]">Rollback</div>
              <div className="text-[18px] text-[#147A53] mt-0.5">{evalResp.rollback_triggered ? `${evalResp.rollback_ms}ms` : 'Standby'}</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
