import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Download, ExternalLink, Loader2, Play } from 'lucide-react';
import {
  compileModel,
  evaluateWatchdogStep,
  fetchPublicPreview,
  fetchWithTimeout,
  runCopilotQuery,
  safeReadJson,
} from '../lib/api';

const PHASE_NOTES = [
  {
    label: 'Available today',
    items: [
      'Static CGO-free Go 1.26 agent (v0.8.0) for linux/arm64, linux/amd64, darwin/arm64 with CycloneDX 1.5 SBOM',
      'Ed25519 manifest signing + SHA-256 checksums before atomic slots/{A,B} symlink swaps',
      'bsdiff4 delta patching (-97.1% transfer) and 500 MB SQLite WAL offline ring buffer',
      'Multi-silicon compile profiles (TensorRT, Hailo HEF, RKNN, OpenVINO, CoreML, GGUF + LoRA)',
      'Autonomous RAM/thermal watchdog, read-only SQL Copilot, Neon Postgres, and Sentry monitoring',
    ],
  },
  {
    label: 'In progress / next',
    items: [
      'Live billing activation (Stripe USD & Razorpay INR webhooks are wired; awaiting final live keys & KYC)',
      'Kernel eBPF PCIe/DMA memory and thermal tracing probes (Linux 5.15+)',
      'Embedded Wasmtime preprocessing sandbox and air-gapped ISO installer',
    ],
  },
];

const INITIAL_STEPS = [
  { id: 'health', num: '1', title: 'Database & signing readiness', method: 'GET /readyz' },
  { id: 'pubkey', num: '2', title: 'Fetch Ed25519 public key', method: 'GET /v1/keys/public' },
  { id: 'compile', num: '3', title: 'Generate 6 silicon profiles', method: 'POST /v1/compiler/compile' },
  { id: 'fleet', num: '4', title: 'Read fleet drift snapshot', method: 'GET /v1/public/preview' },
  { id: 'copilot', num: '5', title: 'Run read-only SQL query', method: 'POST /v1/public/copilot' },
  { id: 'rollback', num: '6', title: 'Simulate 294ms rollback', method: 'POST /v1/public/watchdog-step' },
];

export function LiveWorkflowShowcase({ standalone = false }) {
  const [diagramTab, setDiagramTab] = useState('arch');
  const [modelName, setModelName] = useState('yolov8n-defect');
  const [precision, setPrecision] = useState('int8');
  const [running, setRunning] = useState(false);
  const [stepStates, setStepStates] = useState({});
  const [expandedId, setExpandedId] = useState(null);
  const [totalMs, setTotalMs] = useState(null);

  const executeSingleStep = async (stepId) => {
    const t0 = performance.now();
    setStepStates((prev) => ({ ...prev, [stepId]: { status: 'running', ms: null, summary: '', data: null } }));
    try {
      let data = null;
      let summary = '';
      if (stepId === 'health') {
        const res = await fetchWithTimeout('/readyz', { headers: { Accept: 'application/json' } }, 12000);
        data = await safeReadJson(res);
        summary = data?.ready
          ? `HTTP ${res.status} · ${data.database} ${data.database_latency_ms}ms · Ed25519=${data.ed25519_signing}`
          : `HTTP ${res.status}`;
      } else if (stepId === 'pubkey') {
        const res = await fetchWithTimeout('/v1/keys/public', { headers: { Accept: 'application/json' } }, 12000);
        data = await safeReadJson(res);
        const pk = String(data?.public_key_ed25519 || '');
        summary = data?.key_id ? `${data.key_id} · ${data.algorithm} · ${pk.slice(0, 16)}…` : 'Key fetched';
      } else if (stepId === 'compile') {
        data = await compileModel({
          model_name: modelName.trim() || 'yolov8n-defect',
          filename: `${(modelName.trim() || 'yolov8n-defect').replace(/\s+/g, '-')}.onnx`,
          precision,
          file_size: 6291456,
        });
        const targets = data?.data?.targets?.length || 6;
        summary = `${data?.compilation_id || 'compiled'} · ${precision.toUpperCase()} · ${targets} targets`;
      } else if (stepId === 'fleet') {
        data = await fetchPublicPreview();
        const devs = data?.devices || [];
        summary = `${data?.fleet_summary?.total_devices ?? devs.length} nodes · ${data?.incidents?.length || 0} recent incidents`;
      } else if (stepId === 'copilot') {
        data = await runCopilotQuery('Show drifting devices and latest rollback incident');
        summary = String(data?.answer || 'Done').split('\n')[0].slice(0, 96);
      } else if (stepId === 'rollback') {
        data = await evaluateWatchdogStep({ ram_pct: 93, temp_c: 86, kl_score: 0.58 });
        summary = `${data?.degrade_action || 'atomic_ab_symlink_rollback'} · ${data?.rollback_ms ?? 294}ms`;
      }
      const ms = Math.round(performance.now() - t0);
      setStepStates((prev) => ({ ...prev, [stepId]: { status: 'done', ms, summary, data } }));
      return ms;
    } catch (err) {
      const ms = Math.round(performance.now() - t0);
      setStepStates((prev) => ({
        ...prev,
        [stepId]: { status: 'error', ms, summary: err?.message || 'Request failed', data: { error: String(err) } },
      }));
      return ms;
    }
  };

  const runCompleteFlow = async () => {
    if (running) return;
    setRunning(true);
    setTotalMs(null);
    const start = performance.now();
    for (const s of INITIAL_STEPS) {
      await executeSingleStep(s.id);
    }
    setTotalMs(Math.round(performance.now() - start));
    setRunning(false);
  };

  const completedCount = INITIAL_STEPS.filter((s) => stepStates[s.id]?.status === 'done').length;

  return (
    <section
      id="workflow"
      className={`bg-[#F8F9FA] ${standalone ? 'pt-28 pb-20' : 'py-16 md:py-24'} border-b border-[#E2E8F0]`}
    >
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-[640px]">
            {standalone ? (
              <h1 className="hero-h font-semibold text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.1] tracking-[-0.03em] text-[#0F172A]">
                Architecture and end-to-end API flow
              </h1>
            ) : (
              <h2 className="font-semibold text-[clamp(1.6rem,2.5vw,2.05rem)] leading-[1.15] tracking-[-0.025em] text-[#0F172A]">
                How the control plane works
              </h2>
            )}
            <p className="text-[15.5px] text-[#475569] leading-[1.6]">
              Inspect the v0.8.0 system diagram, then run all six live endpoints against the real
              control plane below—from database health and Ed25519 keys through compilation and
              simulated rollback.
            </p>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <a href="/architecture-dynamic.svg?v=5" target="_blank" rel="noreferrer" className="cta-secondary !h-9 !text-[13px] !px-3">
              <ExternalLink size={13} /> Open SVG
            </a>
            <a href="/architecture.webp" download="mlopsde-architecture.webp" className="cta-secondary !h-9 !text-[13px] !px-3">
              <Download size={13} /> Download
            </a>
            {!standalone && (
              <a href="/workflow" className="cta-ink !h-9 !text-[13px] !px-3.5">
                Full page <ArrowRight size={13} />
              </a>
            )}
          </div>
        </div>

        {/* Diagram frame */}
        <div className="rounded-[8px] border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="px-4 py-2.5 bg-[#F8F9FA] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Architecture diagram view">
              <button
                type="button"
                role="tab"
                aria-selected={diagramTab === 'arch'}
                onClick={() => setDiagramTab('arch')}
                className={`seg-inline px-3 h-8 rounded-[6px] text-[12.5px] cursor-pointer ${
                  diagramTab === 'arch' ? 'bg-[#0F172A] text-white font-medium' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                System architecture
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={diagramTab === 'canary'}
                onClick={() => setDiagramTab('canary')}
                className={`seg-inline px-3 h-8 rounded-[6px] text-[12.5px] cursor-pointer ${
                  diagramTab === 'canary' ? 'bg-[#0F172A] text-white font-medium' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Canary &amp; rollback flow
              </button>
            </div>
            <span className="font-mono-tech text-[11px] text-[#64748B]">mlopsde.me v0.8.0</span>
          </div>
          <div className="bg-white p-2 sm:p-4">
            {diagramTab === 'arch' ? (
              <img
                src="/architecture-dynamic.svg?v=5"
                alt="mlopsde.me v0.8.0 system architecture diagram"
                width="1280"
                height="740"
                loading="lazy"
                className="w-full h-auto block rounded-[6px] border border-[#E2E8F0]"
              />
            ) : (
              <img
                src="/canary-workflow-dynamic.svg?v=5"
                alt="Six-step canary rollout and 294ms rollback workflow diagram"
                width="1280"
                height="540"
                loading="lazy"
                className="w-full h-auto block rounded-[6px] border border-[#E2E8F0]"
              />
            )}
          </div>
        </div>

        {/* Clean list-based interactive API runner (replaces 6 identical cards) */}
        <div className="rounded-[8px] border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h3 className="font-semibold text-[15.5px] text-[#0F172A]">Run the 6-step API sequence</h3>
              <p className="text-[12.5px] text-[#64748B]">
                {completedCount}/{INITIAL_STEPS.length} stages passed
                {totalMs !== null ? ` in ${totalMs}ms` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="wf-model-name">Model name</label>
              <input
                id="wf-model-name"
                type="text"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                aria-label="Model name for live compilation test"
                className="bg-white border border-[#CBD5E1] rounded-[6px] px-3 h-9 text-[12px] font-mono-tech text-[#0F172A] w-36 focus:border-[#1D4ED8] focus:outline-none"
                placeholder="yolov8n-defect"
              />
              <label className="sr-only" htmlFor="wf-precision">Quantization precision</label>
              <select
                id="wf-precision"
                value={precision}
                onChange={(e) => setPrecision(e.target.value)}
                aria-label="Quantization precision"
                className="bg-white border border-[#CBD5E1] rounded-[6px] px-2.5 h-9 text-[12px] font-mono-tech text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none cursor-pointer"
              >
                <option value="int8">INT8</option>
                <option value="fp16">FP16</option>
                <option value="q4_k_m">Q4_K_M</option>
              </select>
              <button
                type="button"
                onClick={runCompleteFlow}
                disabled={running}
                className="cta-primary !h-9 !px-3.5 !text-[13px] disabled:opacity-60"
              >
                {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                {running ? 'Running...' : 'Run all 6 steps'}
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            {INITIAL_STEPS.map((step) => {
              const st = stepStates[step.id];
              const isDone = st?.status === 'done';
              const isRun = st?.status === 'running';
              const isOpen = expandedId === step.id && st?.data;
              return (
                <div key={step.id} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="font-mono-tech text-[11.5px] text-[#64748B] w-4 shrink-0">{step.num}</span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[13.5px] text-[#0F172A]">{step.title}</span>
                          <code className="font-mono-tech text-[11px] bg-[#F1F5F9] text-[#475569] px-1.5 py-0.5 rounded-[4px]">
                            {step.method}
                          </code>
                        </div>
                        {st?.summary && (
                          <div className={`text-[11.5px] font-mono-tech mt-0.5 break-words ${st.status === 'error' ? 'text-[#B91C1C]' : 'text-[#047857]'}`}>
                            {st.summary}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono-tech text-[11.5px]">
                      {isRun && <Loader2 size={13} className="animate-spin text-[#1D4ED8]" />}
                      {isDone && (
                        <span className="inline-flex items-center gap-1 text-[#047857]">
                          <CheckCircle2 size={13} /> {st.ms}ms
                        </span>
                      )}
                      {st?.data && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isOpen ? null : step.id)}
                          className="seg-inline text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                        >
                          {isOpen ? 'Hide JSON' : 'JSON'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => executeSingleStep(step.id)}
                        disabled={isRun || running}
                        className="seg-inline text-[#1D4ED8] hover:underline font-sans font-medium text-[12.5px] cursor-pointer disabled:opacity-50"
                      >
                        Run
                      </button>
                    </div>
                  </div>
                  {isOpen && (
                    <pre className="mt-3 bg-[#0F172A] text-slate-200 text-[11px] font-mono-tech p-3.5 rounded-[6px] overflow-x-auto max-h-48">
                      {JSON.stringify(st.data, null, 2).slice(0, 1400)}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Honest 2-column availability status */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {PHASE_NOTES.map((col) => (
            <div key={col.label} className="rounded-[8px] border border-[#E2E8F0] bg-white p-5 space-y-3">
              <h3 className="font-semibold text-[14.5px] text-[#0F172A]">{col.label}</h3>
              <ul className="space-y-2 text-[13.5px] text-[#475569]">
                {col.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                    <span className="mt-2 w-1 h-1 rounded-full bg-[#64748B] shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
