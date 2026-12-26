import React, { useState } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import { PRODUCT_CONFIG } from '../lib/productConfig';

const TERMINAL_TABS = [
  {
    id: 'deploy',
    label: 'deploy',
    prompt: 'mlops deploy yolov8n-defect:v2.4 --canary 10%',
    lines: [
      { text: 'Resolving fleet selector "all" -> 4 devices across 3 architectures', cls: 'text-slate-400' },
      { text: 'Signing manifest with key mlops-ctrl-v1 (Ed25519)... ok', cls: 'text-slate-200' },
      { text: 'Building bsdiff4 deltas against slot A (v2.3):', cls: 'text-slate-400' },
      { text: '  jetson-orin-fab-01   tensorrt-fp16   1.8 MB  (-97.1%)', cls: 'text-emerald-400' },
      { text: '  rk3588-line-04       rknn-int8       1.4 MB  (-97.4%)', cls: 'text-emerald-400' },
      { text: '  hailo8-pi5-02        hailo-hef       1.1 MB  (-96.9%)', cls: 'text-emerald-400' },
      { text: 'Canary ring 1/4 active -> waiting for 60s health probe', cls: 'text-sky-300' },
    ],
  },
  {
    id: 'delta',
    label: 'delta ota',
    prompt: 'mlops diff qwen2.5-1.5b:v1.0 qwen2.5-1.5b:v1.1-lora',
    lines: [
      { text: 'Base weights (GGUF Q4_K_M)           2.50 GB', cls: 'text-slate-400' },
      { text: 'Generated bsdiff4 binary patch      14.20 MB  (0.57% of base)', cls: 'text-emerald-400' },
      { text: 'SHA-256 (patched)   8f9c2a...e41b02  verified', cls: 'text-slate-200' },
      { text: 'Signature (Ed25519) mlops-ctrl-v1    valid', cls: 'text-slate-200' },
      { text: 'Metered cellular (wwan0) transfer saved: 2.48 GB per node', cls: 'text-sky-300' },
    ],
  },
  {
    id: 'rollback',
    label: 'rollback',
    prompt: 'mlopsd --watchdog-log --node jetson-orin-fab-01',
    lines: [
      { text: '14:22:08  temp=79.4C ram=83.6%  throttling batch_size 4 -> 1', cls: 'text-amber-300' },
      { text: '14:22:19  temp=86.1C ram=93.2%  breach persisted > 10s', cls: 'text-rose-400' },
      { text: '14:22:19  atomic symlink swap: slots/B (v2.4) -> slots/A (v2.3)', cls: 'text-slate-200' },
      { text: '14:22:19  health probe 200 OK  recovery=294ms  cloud=offline', cls: 'text-emerald-400' },
      { text: '14:22:20  incident appended to SQLite WAL audit chain', cls: 'text-slate-400' },
    ],
  },
];

const FALLBACK_FLEET = [
  { id: 'jetson-orin-fab-01', hw_class: 'Jetson Orin NX', model_name: 'yolov8n-defect', model_tag: 'v2.4', metadata: { ram_pct: 61, temp_c: 57, degraded: false } },
  { id: 'rk3588-line-04', hw_class: 'RK3588 NPU', model_name: 'yolov8n-defect', model_tag: 'v2.4', metadata: { ram_pct: 84, temp_c: 79, degraded: true } },
  { id: 'hailo8-pi5-02', hw_class: 'RPi 5 + Hailo-8', model_name: 'yolov8n-defect', model_tag: 'v2.4', metadata: { ram_pct: 48, temp_c: 52, degraded: false } },
  { id: 'openvino-inspect-03', hw_class: 'Intel Core / Arc', model_name: 'yolov8n-defect', model_tag: 'v2.4', metadata: { ram_pct: 53, temp_c: 55, degraded: false } },
];

export function HeroSection({ preview, sessionUser = null }) {
  const [termTab, setTermTab] = useState('deploy');
  const [osTab, setOsTab] = useState('posix');
  const [installMode, setInstallMode] = useState('standard');
  const [copied, setCopied] = useState(false);

  const installCommands = {
    posix: {
      standard: 'curl -fsSL https://mlopsde.me/install.sh | sh',
      dryrun: 'curl -fsSL https://mlopsde.me/install.sh | sh -s -- --dry-run',
      probe: 'curl -fsSL https://mlopsde.me/install.sh | sh -s -- --probe-only',
    },
    win: {
      standard: 'irm https://mlopsde.me/install.ps1 | iex',
      dryrun: '& ([scriptblock]::Create((irm https://mlopsde.me/install.ps1))) -DryRun',
      probe: '& ([scriptblock]::Create((irm https://mlopsde.me/install.ps1))) -ProbeOnly',
    },
  };

  const activeCommand = installCommands[osTab][installMode];
  const activeTabData = TERMINAL_TABS.find((t) => t.id === termTab) || TERMINAL_TABS[0];
  const fleetRows = (preview?.devices?.length ? preview.devices : FALLBACK_FLEET).slice(0, 4);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCommand);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      id="overview"
      className="bg-white pt-24 md:pt-28 pb-14 md:pb-20 border-b border-[#E2E8F0]"
    >
      <div className="max-w-[1200px] mx-auto px-5 md:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-start gap-10 lg:gap-12">
          {/* Left column: plain, direct engineering value prop */}
          <div className="lg:col-span-6 space-y-5 min-w-0 lg:pt-2">
            <a
              href={sessionUser ? '/dashboard' : 'https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases'}
              className="inline-flex items-center gap-2 text-[13px] font-medium text-[#1D4ED8] hover:text-[#1E40AF] transition-colors"
            >
              <span>
                {sessionUser
                  ? `Signed in · ${String(sessionUser.tier || 'starter').toUpperCase()} workspace`
                  : 'mlopsd v0.8.0 is out — Apache 2.0 Go agent'}
              </span>
              <ArrowRight size={13} />
            </a>

            <h1 className="hero-h font-semibold text-[clamp(2rem,3.6vw,3.05rem)] leading-[1.09] tracking-[-0.03em] text-[#0F172A]">
              <span className="block">Model deployments</span>
              <span className="block">that survive bad networks</span>
              <span className="block">and hot edge boards.</span>
            </h1>

            <p className="text-[16px] text-[#475569] max-w-[490px] leading-[1.6]">
              One static Go daemon ({PRODUCT_CONFIG.agent.compressedShort}) for Jetson, Hailo-8,
              Rockchip RK3588, OpenVINO, CoreML, and GGUF models. Ships signed{' '}
              <code className="font-mono-tech text-[13px] bg-[#F1F5F9] text-[#0F172A] px-1.5 py-0.5 rounded-[4px]">bsdiff4</code>{' '}
              deltas and rolls back locally in {PRODUCT_CONFIG.performance.rollbackMedianMs}ms when RAM or thermals spike.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
              {sessionUser ? (
                <>
                  <a href="/dashboard" className="cta-primary">
                    <span>Open console</span>
                    <ArrowRight size={14} />
                  </a>
                  <a href="/dashboard?tab=settings" className="cta-secondary">
                    API keys
                  </a>
                </>
              ) : (
                <>
                  <a href="/login" className="cta-primary">
                    <span>Start free (10 nodes)</span>
                    <ArrowRight size={14} />
                  </a>
                  <a href="/docs" className="cta-secondary">
                    Read the docs
                  </a>
                </>
              )}
            </div>

            {/* Single compact install command bar */}
            <div className="pt-2 space-y-2 w-full max-w-[500px] min-w-0">
              <div className="flex items-center justify-between gap-1.5 sm:gap-2 bg-[#F8F9FA] rounded-[6px] pl-2.5 sm:pl-3 pr-1 sm:pr-1.5 h-10 border border-[#CBD5E1] min-w-0">
                <code className="font-mono-tech text-[10px] sm:text-[12px] tracking-[-0.02em] sm:tracking-normal text-[#0F172A] overflow-x-auto whitespace-nowrap min-w-0 flex-1">
                  {activeCommand}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="seg-inline w-7 h-7 rounded-[4px] hover:bg-[#E2E8F0] text-[#475569] hover:text-[#0F172A] shrink-0 grid place-items-center cursor-pointer transition-colors"
                  aria-label="Copy install command"
                >
                  {copied ? <Check size={14} className="text-[#047857]" /> : <Copy size={13} />}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[12px] text-[#64748B]">
                <div className="inline-flex items-center gap-3 font-mono-tech text-[11px]">
                  {[
                    { id: 'posix', label: 'sh' },
                    { id: 'win', label: 'ps1' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setOsTab(p.id)}
                      className={`seg-inline cursor-pointer ${
                        osTab === p.id ? 'text-[#0F172A] font-semibold underline underline-offset-4 decoration-[#1D4ED8]' : 'hover:text-[#0F172A]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                  <span className="text-[#CBD5E1]" aria-hidden="true">|</span>
                  {[
                    { id: 'standard', label: 'install' },
                    { id: 'dryrun', label: osTab === 'win' ? '-DryRun' : '--dry-run' },
                    { id: 'probe', label: osTab === 'win' ? '-ProbeOnly' : '--probe-only' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setInstallMode(m.id)}
                      className={`seg-inline cursor-pointer whitespace-nowrap ${
                        installMode === m.id ? 'text-[#0F172A] font-medium' : 'hover:text-[#0F172A]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <a href="/demo" className="text-[#475569] hover:text-[#1D4ED8] transition-colors">
                  Watch 40s demo
                </a>
              </div>
            </div>
          </div>

          {/* Right column: real interactive CLI terminal + live fleet preview */}
          <div className="lg:col-span-6 space-y-3 min-w-0" data-testid="hero-terminal">
            <div className="rounded-[10px] border border-[#1E293B] bg-[#0F172A] overflow-hidden shadow-[0_12px_32px_-16px_rgba(15,23,42,0.3)]">
              <div className="flex items-center justify-between px-3.5 h-10 bg-[#1E293B] border-b border-white/10">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-500/70" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-500/70" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-500/70" />
                </div>
                <div className="flex items-center gap-1" role="tablist" aria-label="CLI workflow examples">
                  {TERMINAL_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={termTab === t.id}
                      onClick={() => setTermTab(t.id)}
                      className={`seg-inline px-2.5 py-1 rounded-[4px] font-mono-tech text-[11px] cursor-pointer transition-colors ${
                        termTab === t.id
                          ? 'bg-[#0F172A] text-white font-medium'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 sm:p-5 font-mono-tech text-[11.5px] sm:text-[12px] leading-[1.65] overflow-x-auto min-h-[212px]">
                <div className="text-slate-100 mb-2 whitespace-nowrap">
                  <span className="text-[#60A5FA] mr-2">$</span>
                  {activeTabData.prompt}
                </div>
                <div className="space-y-1">
                  {activeTabData.lines.map((line) => (
                    <div key={line.text} className={`${line.cls} whitespace-pre`}>
                      {line.text}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Compact live fleet status table pulled from /v1/public/preview */}
            <div className="rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] overflow-hidden">
              <div className="px-3.5 py-2 bg-[#F8F9FA] border-b border-[#E2E8F0] flex items-center justify-between text-[11.5px] text-[#475569]">
                <span className="font-medium text-[#0F172A]">Sandbox fleet ({fleetRows.length} nodes)</span>
                <a href="/dashboard" className="text-[#1D4ED8] hover:underline">Open console</a>
              </div>
              <div className="divide-y divide-[#F1F5F9] text-[12px]">
                {fleetRows.map((node) => {
                  const m = node.metadata || {};
                  const degraded = Boolean(m.degraded);
                  return (
                    <div key={node.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            degraded ? 'bg-[#B45309]' : 'bg-[#047857]'
                          }`}
                        />
                        <span className="font-mono-tech text-[11.5px] text-[#0F172A] truncate">{node.id}</span>
                        <span className="hidden sm:inline text-[#64748B] truncate">{node.hw_class}</span>
                      </div>
                      <div className="flex items-center gap-3 font-mono-tech text-[11px] shrink-0">
                        <span className="text-[#475569]">{m.ram_pct ?? 55}% RAM</span>
                        <span className={degraded ? 'text-[#B45309] font-medium' : 'text-[#047857]'}>
                          {degraded ? 'batch=1' : 'healthy'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Quiet 4-fact summary row */}
        <div className="mt-14 pt-6 border-t border-[#E2E8F0] grid grid-cols-2 lg:grid-cols-4 gap-6 text-[13.5px]">
          <div>
            <div className="font-semibold text-[#0F172A] tabular-nums">97.1% smaller deltas</div>
            <div className="text-[#64748B] mt-0.5">bsdiff4 binary patches &amp; LoRA swaps</div>
          </div>
          <div>
            <div className="font-semibold text-[#0F172A] tabular-nums">294ms local rollback</div>
            <div className="text-[#64748B] mt-0.5">Measured median on Jetson Orin</div>
          </div>
          <div>
            <div className="font-semibold text-[#0F172A]">6 hardware targets</div>
            <div className="text-[#64748B] mt-0.5">CUDA, Hailo, RKNN, OpenVINO, CoreML, GGUF</div>
          </div>
          <div>
            <div className="font-semibold text-[#0F172A]">Apache 2.0 edge agent</div>
            <div className="text-[#64748B] mt-0.5">Ed25519 signed · CycloneDX 1.5 SBOM</div>
          </div>
        </div>
      </div>
    </section>
  );
}
