import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Database, HardDrive, MessageSquareCode, Send, Wifi } from 'lucide-react';
import { runCopilotQuery } from '../lib/api';

const PRESET_QUESTIONS = [
  'Show RK3588 boards running firmware <2.1 with >5% drift',
  'Summarize recent rollback incidents and hard examples',
  'List active fleet nodes and drift scores',
];

export function CopilotActiveLearningFrame({ preview }) {
  const [question, setQuestion] = useState(PRESET_QUESTIONS[0]);
  const [copilotResp, setCopilotResp] = useState(null);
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
    askCopilot(PRESET_QUESTIONS[0]);
  }, []);

  const examples = preview?.hard_examples || [];
  const exportInfo = preview?.export_manifest || {};

  return (
    <section className="band-white py-20 md:py-28">
      <div className="max-w-[1340px] mx-auto px-5 md:px-10 space-y-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-black/8"
        >
          <div>
            <div className="flex items-center gap-3 font-mono-tech text-[11px] tracking-[0.08em] text-[#7C808B] mb-3">
              <span className="text-[#FF5A1F] font-semibold">[ 4 / 6 ]</span>
              <span>OPS COPILOT &amp; 500 MB ACTIVE LEARNING BUFFER</span>
            </div>
            <h2 className="font-display font-bold text-[clamp(2rem,3.5vw,2.9rem)] leading-[1.06] text-[#111214]">
              Turn field anomalies into{' '}
              <span className="font-serif-accent text-[clamp(2.2rem,3.8vw,3.15rem)]">
                retrainable datasets
              </span>
              .
            </h2>
          </div>

          {/* Twinkle-inspired Flat Swiss Pastel KPI Cards */}
          <div className="flex items-center gap-3">
            <div className="px-5 py-3 rounded-2xl bg-[#E3EAFC] text-[#223B7C]">
              <div className="font-display font-bold text-2xl leading-none">97.1%</div>
              <div className="text-[11px] font-medium mt-1">Delta BW Saved</div>
            </div>
            <div className="px-5 py-3 rounded-2xl bg-[#DFF3E4] text-[#135D33]">
              <div className="font-display font-bold text-2xl leading-none">294ms</div>
              <div className="text-[11px] font-medium mt-1">Atomic Rollback</div>
            </div>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Ops Copilot Card (Flat Stone Well, Zero Clunky Borders) */}
          <div className="lg:col-span-6 rounded-3xl bg-[#F4F3EE] p-7 md:p-8 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
                  <MessageSquareCode size={15} className="text-[#FF5A1F]" />
                  CONTROL-PLANE OPS COPILOT
                </span>
                <span className="font-mono-tech text-[10px] px-2.5 py-0.5 rounded-full bg-white text-[#52565F]">
                  READ-ONLY SQL + SLM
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
                    className={`text-left px-3 py-1.5 rounded-lg font-mono-tech text-[11px] cursor-pointer transition-colors ${
                      question === q
                        ? 'bg-[#111214] text-white'
                        : 'bg-white text-[#4D515A] hover:text-[#111214]'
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
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask fleet SQL copilot..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-white text-xs font-mono-tech text-[#111214] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="cta-ink !py-2.5 !px-4 !text-xs shrink-0"
                >
                  <Send size={12} />
                  {loading ? 'Running...' : 'Query'}
                </button>
              </form>

              <div className="rounded-2xl bg-white p-5 space-y-2 min-h-[160px]">
                <div className="flex items-center justify-between font-mono-tech text-[10px] text-[#7C808B]">
                  <span>POST /v1/public/copilot</span>
                  <span>
                    {(copilotResp?.tools_invoked || []).join(' · ') || 'execute_readonly_sql'}
                  </span>
                </div>
                <pre className="whitespace-pre-wrap font-mono-tech text-xs text-[#111214] leading-relaxed">
                  {copilotResp?.answer || 'Executing diagnostic query against fleet SQLite state...'}
                </pre>
              </div>
            </div>
          </div>

          {/* 500 MB Wi-Fi Active Learning Card */}
          <div className="lg:col-span-6 rounded-3xl bg-[#F4F3EE] p-7 md:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
                  <HardDrive size={15} className="text-[#FF5A1F]" />
                  500 MB WI-FI HARD-EXAMPLE BUFFER
                </span>
                <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] px-2.5 py-0.5 rounded-full bg-[#DFF3E4] text-[#135D33] font-semibold">
                  <Wifi size={11} /> wlan0 Unmetered Only
                </span>
              </div>

              <p className="text-xs text-[#4D515A] leading-relaxed">
                High-KL frames deduplicate on-device via 64-bit pHash inside a 500 MB SQLite WAL ring
                store when operating on metered <code className="font-mono-tech">wwan0</code> cellular
                links, trickling up to S3 or Hugging Face once docked on unmetered Wi-Fi.
              </p>

              <div className="space-y-2">
                {examples.slice(0, 3).map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between p-3.5 rounded-xl bg-white font-mono-tech text-[11px]"
                  >
                    <div>
                      <div className="font-semibold text-[#111214]">
                        {ex.device_id} · pHash {ex.phash}
                      </div>
                      <div className="text-[#7C808B]">
                        {ex.model_name} ({ex.model_tag}) · KL {(ex.kl_score || 0).toFixed(2)}
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F4F3EE] text-[#4D515A]">
                      {ex.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white p-4 space-y-1.5 font-mono-tech text-[11px]">
              <div className="flex items-center gap-1.5 text-[#111214] font-semibold">
                <Database size={13} className="text-[#FF5A1F]" /> S3 &amp; Hugging Face Dataset Export
              </div>
              <div className="text-[#52565F] truncate">
                S3: <span className="text-[#111214]">{exportInfo.s3_export_uri || 's3://mlops-active-learning/hard-examples/key_demo/'}</span>
              </div>
              <div className="text-[#52565F] truncate">
                HF: <span className="text-[#111214]">{exportInfo.huggingface_repo || 'mlopsde-edge/hard-examples'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
