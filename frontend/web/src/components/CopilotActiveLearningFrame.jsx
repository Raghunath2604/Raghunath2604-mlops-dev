import React, { useEffect, useRef, useState } from 'react';
import { Database, HardDrive, MessageSquareCode, Send, Wifi } from 'lucide-react';
import { runCopilotQuery } from '../lib/api';
import { LoadingSpinner, SkeletonRow } from './uiFeedback';

const PRESET_QUESTIONS = [
  'Show RK3588 boards running firmware <2.1 with >5% drift',
  'Summarize recent rollback incidents and hard examples',
  'List active fleet nodes and drift scores',
];

const INITIAL_COPILOT_RESP = {
  success: true,
  tools_invoked: ['execute_readonly_sql'],
  answer:
    'Read-only sandbox ready: 4 reference boards tracked (Jetson Orin NX, Rockchip RK3588, Raspberry Pi 5 + Hailo-8, Intel/CoreML targets). Click Query or a preset to inspect live telemetry.',
};

export function CopilotActiveLearningFrame({ preview }) {
  const sectionRef = useRef(null);
  const [question, setQuestion] = useState(PRESET_QUESTIONS[0]);
  const [copilotResp, setCopilotResp] = useState(INITIAL_COPILOT_RESP);
  const [loading, setLoading] = useState(false);

  const askCopilot = async (q = question) => {
    setLoading(true);
    try {
      const resp = await runCopilotQuery(q);
      setCopilotResp(resp);
    } catch (err) {
      setCopilotResp({ answer: err.message || 'Copilot query unavailable', tools_invoked: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver !== 'function') return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          askCopilot(PRESET_QUESTIONS[0]);
          io.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const examples = preview?.hard_examples || [];
  const exportInfo = preview?.export_manifest || {};

  return (
    <section ref={sectionRef} id="copilot" className="band-white py-14 md:py-20">
      <div className="max-w-[1340px] mx-auto px-5 md:px-10 space-y-8">
        <div
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-black/8"
        >
          <div>
            <div className="kicker-index mb-3">
              05 — Ops Copilot &amp; 500 MB Active Learning Ring
            </div>
            <h2 className="font-display font-semibold text-[clamp(1.7rem,2.7vw,2.28rem)] leading-[1.1] tracking-[-0.018em] text-[#111214]">
              Turn field anomalies into curated datasets.
            </h2>
          </div>

          {/* Clean Hairline Key Telemetry Metrics (Zero Pastel Blocks) */}
          <div className="flex items-center gap-8 font-mono-tech">
            <div className="border-l border-black/15 pl-4">
              <div className="font-display font-bold text-2xl text-[#111214] leading-none">97.1%</div>
              <div className="text-[11px] text-[#52565F] mt-1">Delta BW Saved</div>
            </div>
            <div className="border-l border-black/15 pl-4">
              <div className="font-display font-bold text-2xl text-[#111214] leading-none">294ms</div>
              <div className="text-[11px] text-[#52565F] mt-1">Atomic Rollback</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Ops Copilot Card (Crisp White Bordered Spec Surface) */}
          <div className="lg:col-span-6 rounded-2xl bg-[#FAF9F6] border border-black/10 p-7 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
                  <MessageSquareCode size={14} className="text-[#FF5A1F]" />
                  Fleet SQL Copilot
                </span>
                <span className="font-mono-tech text-[10px] text-[#52565F]">
                  Read-only diagnostics
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {PRESET_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setQuestion(q);
                      askCopilot(q);
                    }}
                    className={`text-left px-3 py-1.5 rounded-lg font-mono-tech text-[11px] border cursor-pointer transition-colors ${
                      question === q
                        ? 'bg-[#111214] border-[#111214] text-white'
                        : 'bg-white border-black/8 text-[#4D515A] hover:text-[#111214]'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  askCopilot(question);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  aria-label="Ask fleet SQL copilot"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask fleet SQL copilot..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-black/10 text-xs font-mono-tech text-[#111214] focus:outline-none focus:border-[#111214]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="cta-ink !py-2.5 !px-4 !text-xs shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading ? <LoadingSpinner /> : <Send size={12} />}
                  {loading ? 'Running...' : 'Query'}
                </button>
              </form>

              <div className="rounded-xl bg-white border border-black/8 p-4 space-y-2 min-h-[156px]">
                <div className="flex items-center justify-between font-mono-tech text-[10px] text-[#565A63]">
                  <span>DIAGNOSTIC RESULT</span>
                  <span>
                    {(copilotResp?.tools_invoked || []).join(' · ') || 'execute_readonly_sql'}
                  </span>
                </div>
                {loading && !copilotResp ? (
                  <div className="space-y-2 pt-2">
                    <SkeletonRow height="14px" />
                    <SkeletonRow height="14px" />
                    <SkeletonRow height="14px" className="!w-3/4" />
                  </div>
                ) : (
                  <pre className="whitespace-pre-wrap font-mono-tech text-xs text-[#111214] leading-relaxed">
                    {copilotResp?.answer || 'Executing diagnostic query against fleet SQLite state...'}
                  </pre>
                )}
              </div>
            </div>
          </div>

          {/* 500 MB Wi-Fi Active Learning Card */}
          <div className="lg:col-span-6 rounded-2xl bg-[#FAF9F6] border border-black/10 p-7 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
                  <HardDrive size={14} className="text-[#FF5A1F]" />
                  Wi-Fi Hard-Example Ring Buffer
                </span>
                <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] text-[#135D33] font-semibold">
                  <Wifi size={11} /> wlan0 unmetered
                </span>
              </div>

              <p className="text-xs text-[#4D515A] leading-relaxed">
                High-KL frames deduplicate on-device via 64-bit pHash inside a 500 MB SQLite WAL ring
                store when operating on metered <code className="font-mono-tech">wwan0</code> cellular
                links, trickling up to S3 or Hugging Face once docked on unmetered Wi-Fi.
              </p>

              <div className="rounded-xl border border-black/8 bg-white divide-y divide-black/6 overflow-hidden">
                {examples.slice(0, 3).map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between p-3.5 font-mono-tech text-[11px]"
                  >
                    <div>
                      <div className="font-semibold text-[#111214]">
                        {ex.device_id} · pHash {ex.phash}
                      </div>
                      <div className="text-[#565A63]">
                        {ex.model_name} ({ex.model_tag}) · KL {(ex.kl_score || 0).toFixed(2)}
                      </div>
                    </div>
                    <span className="text-[#4D515A]">
                      {ex.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-white border border-black/8 p-4 space-y-1 font-mono-tech text-[11px] min-w-0">
              <div className="flex items-center gap-1.5 text-[#111214] font-semibold">
                <Database size={13} className="text-[#FF5A1F] shrink-0" /> S3 &amp; Hugging Face Dataset Export
              </div>
              <div className="text-[#52565F] break-all leading-snug">
                S3: <span className="text-[#111214]">{exportInfo.s3_export_uri || 's3://mlops-active-learning/hard-examples/key_demo/'}</span>
              </div>
              <div className="text-[#52565F] break-all leading-snug">
                HF: <span className="text-[#111214]">{exportInfo.huggingface_repo || 'mlopsde-edge/hard-examples'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
