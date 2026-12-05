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
    <section className="py-10 px-4 md:px-8">
      <div className="max-w-[1260px] mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55 }}
          className="atelier-frame p-6 sm:p-8 md:p-12"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[rgba(17,18,20,0.08)]">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <span className="font-mono-tech text-xs font-semibold text-[#FF5A1F]">
                  [ 04 / 06 ]
                </span>
                <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#828690]">
                  Ops Copilot &amp; Active Learning Ring Buffer
                </span>
              </div>
              <h2 className="font-display font-bold text-[clamp(1.85rem,3.3vw,2.65rem)] leading-[1.08] text-[#111214]">
                Turn drift into{' '}
                <span className="font-serif-accent text-[clamp(2rem,3.5vw,2.9rem)]">
                  retrainable datasets
                </span>{' '}
                automatically.
              </h2>
            </div>

            {/* Muted Swiss KPI Tiles from Reference Image 4 */}
            <div className="flex items-center gap-3">
              <div className="px-4 py-2.5 rounded-2xl bg-[#E3EAFC] text-[#223B7C]">
                <div className="font-display font-bold text-xl leading-none">97.1%</div>
                <div className="text-[11px] font-medium mt-1">Delta BW Saved</div>
              </div>
              <div className="px-4 py-2.5 rounded-2xl bg-[#DFF3E4] text-[#135D33]">
                <div className="font-display font-bold text-xl leading-none">294ms</div>
                <div className="text-[11px] font-medium mt-1">Local Rollback</div>
              </div>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Card: Live Read-Only SQL Ops Copilot */}
            <div className="lg:col-span-6 atelier-subcard p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
                    <MessageSquareCode size={15} className="text-[#FF5A1F]" />
                    CONTROL-PLANE OPS COPILOT
                  </span>
                  <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded bg-white border border-[rgba(17,18,20,0.08)] text-[#4D515A]">
                    READ-ONLY SQL + 3B SLM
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
                      className={`text-left px-2.5 py-1.5 rounded-lg font-mono-tech text-[11px] border cursor-pointer transition-colors ${
                        question === q
                          ? 'bg-[#111214] text-white border-[#111214]'
                          : 'bg-white text-[#4D515A] border-[rgba(17,18,20,0.09)] hover:border-[#111214]'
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
                    className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-[rgba(17,18,20,0.12)] font-mono-tech text-xs text-[#111214] focus:outline-none focus:border-[#111214]"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="cta-ink !py-2 !px-4 !text-xs shrink-0"
                  >
                    <Send size={12} />
                    {loading ? 'Running...' : 'Query'}
                  </button>
                </form>

                <div className="rounded-xl bg-white border border-[rgba(17,18,20,0.08)] p-4 space-y-2 min-h-[160px]">
                  <div className="flex items-center justify-between font-mono-tech text-[10px] text-[#828690]">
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

            {/* Right Card: 500 MB Wi-Fi Ring Buffer & Active Learning Export */}
            <div className="lg:col-span-6 atelier-subcard p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
                    <HardDrive size={15} className="text-[#FF5A1F]" />
                    500 MB WI-FI HARD-EXAMPLE RING BUFFER
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] px-2 py-0.5 rounded bg-[#DFF3E4] text-[#135D33] font-semibold">
                    <Wifi size={11} /> wlan0 Unmetered Only
                  </span>
                </div>

                <p className="text-xs text-[#4D515A] leading-relaxed">
                  High-KL frames deduplicate on-device via 64-bit pHash and buffer inside a 500 MB
                  SQLite WAL ring store while on metered <code className="font-mono-tech">wwan0</code>{' '}
                  cellular links—trickle syncing cleanly to S3 and Hugging Face Datasets on Wi-Fi.
                </p>

                <div className="space-y-2">
                  {examples.slice(0, 3).map((ex) => (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-white border border-[rgba(17,18,20,0.08)] font-mono-tech text-[11px]"
                    >
                      <div>
                        <div className="font-semibold text-[#111214]">
                          {ex.device_id} · pHash {ex.phash}
                        </div>
                        <div className="text-[#828690]">
                          {ex.model_name} ({ex.model_tag}) · KL {(ex.kl_score || 0).toFixed(2)}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#F5F4F0] text-[#4D515A]">
                        {ex.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-[rgba(17,18,20,0.08)] p-4 space-y-2 font-mono-tech text-[11px]">
                <div className="flex items-center gap-1.5 text-[#111214] font-semibold">
                  <Database size={13} className="text-[#FF5A1F]" /> Active Learning Export Targets
                </div>
                <div className="text-[#4D515A] truncate">
                  S3 Bucket: <span className="text-[#111214]">{exportInfo.s3_export_uri || 's3://mlops-active-learning/hard-examples/key_demo/'}</span>
                </div>
                <div className="text-[#4D515A] truncate">
                  Hugging Face: <span className="text-[#111214]">{exportInfo.huggingface_repo || 'mlopsde-edge/hard-examples'}</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
