import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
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
  answer: 'Read-only Postgres role ready (SELECT-only views, LIMIT 100, 2000ms statement_timeout). Select a prompt or type a query.',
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
    <section ref={sectionRef} id="copilot" className="bg-white py-16 md:py-24 border-b border-[#E2E8F0]">
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 space-y-8">
        <div className="max-w-[660px] space-y-2.5">
          <h2 className="font-semibold text-[clamp(1.6rem,2.5vw,2.05rem)] leading-[1.15] tracking-[-0.025em] text-[#0F172A]">
            Fleet SQL queries and offline hard-example capture
          </h2>
          <p className="text-[15.5px] text-[#475569] leading-[1.6]">
            Query fleet telemetry in plain English over a read-only PostgreSQL view. High-drift
            frames stay deduplicated inside a 500 MB local SQLite WAL buffer until the device docks
            on unmetered Wi-Fi.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-[8px] border border-[#E2E8F0] bg-[#F8F9FA] p-5 space-y-4">
            <div className="flex items-center justify-between text-[13px]">
              <h3 className="font-semibold text-[#0F172A]">Read-only SQL copilot</h3>
              <span className="font-mono-tech text-[11px] text-[#64748B]">SELECT-only · LIMIT 100</span>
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
                  className={`seg-inline text-left px-2.5 py-1.5 rounded-[6px] text-[11.5px] border cursor-pointer transition-colors ${
                    question === q
                      ? 'bg-[#0F172A] border-[#0F172A] text-white'
                      : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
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
                className="flex-1 px-3 h-10 rounded-[6px] bg-white border border-[#CBD5E1] text-[12.5px] font-mono-tech text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
              />
              <button type="submit" disabled={loading} className="cta-ink !h-10 !px-3.5 !text-[13px] shrink-0 disabled:opacity-60">
                {loading ? <LoadingSpinner /> : <Send size={13} />}
                {loading ? 'Running' : 'Run'}
              </button>
            </form>

            <div className="rounded-[6px] bg-[#0F172A] text-slate-200 p-4 min-h-[152px] space-y-2">
              <div className="font-mono-tech text-[10.5px] text-slate-400">
                {(copilotResp?.tools_invoked || []).join(' · ') || 'execute_readonly_sql'}
              </div>
              {loading && !copilotResp ? (
                <div className="space-y-2 pt-2">
                  <SkeletonRow height="14px" />
                  <SkeletonRow height="14px" />
                </div>
              ) : (
                <pre className="whitespace-pre-wrap font-mono-tech text-[11.5px] text-slate-100 leading-relaxed">
                  {copilotResp?.answer}
                </pre>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-[8px] border border-[#E2E8F0] bg-[#F8F9FA] p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[13px]">
                <h3 className="font-semibold text-[#0F172A]">Wi-Fi hard-example ring buffer</h3>
                <span className="font-mono-tech text-[11px] text-[#047857]">500 MB SQLite WAL cap</span>
              </div>
              <p className="text-[13px] text-[#475569] leading-relaxed">
                Metered <code className="font-mono-tech text-[12px]">wwan0</code> links never upload raw video frames.
                64-bit pHash deduplication queues anomalous frames locally until <code className="font-mono-tech text-[12px]">wlan0</code> is back.
              </p>

              <div className="rounded-[6px] border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9] overflow-hidden">
                {examples.slice(0, 3).map((ex) => (
                  <div key={ex.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 font-mono-tech text-[11.5px]">
                    <div className="min-w-0">
                      <div className="font-medium text-[#0F172A] truncate">{ex.device_id} · pHash {ex.phash}</div>
                      <div className="text-[#64748B] truncate">{ex.model_name} ({ex.model_tag}) · KL {(ex.kl_score || 0).toFixed(2)}</div>
                    </div>
                    <span className="text-[#475569] shrink-0">{ex.status}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[6px] bg-white border border-[#E2E8F0] p-3.5 font-mono-tech text-[11px] space-y-1">
              <div className="text-[#475569] break-all">
                S3: <span className="text-[#0F172A]">{exportInfo.s3_export_uri || 's3://mlops-active-learning/hard-examples/key_demo/'}</span>
              </div>
              <div className="text-[#475569] break-all">
                HF: <span className="text-[#0F172A]">{exportInfo.huggingface_repo || 'mlopsde-edge/hard-examples'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
