import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, RotateCcw, Send } from 'lucide-react';
import { runCopilotQuery } from '../lib/api';

export function IncidentsPage({ preview }) {
  const incidents = preview?.incidents || [];
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [question, setQuestion] = useState('Summarize recent rollback incidents and hard examples');
  const [copilotAns, setCopilotAns] = useState(null);
  const [loading, setLoading] = useState(false);

  const selected = incidents[selectedIdx];

  const handleAnalyze = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const resp = await runCopilotQuery(question);
      setCopilotAns(resp);
    } catch (err) {
      setCopilotAns({ answer: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main>
      <section className="band-stone pt-28 pb-16">
        <div className="max-w-[1340px] mx-auto px-5 md:px-10">
          <div className="flex items-center gap-3 font-mono-tech text-[11px] tracking-[0.08em] text-[#7C808B] mb-3">
            <span className="text-[#FF5A1F] font-semibold">[ INCIDENTS &amp; COPILOT ]</span>
            <span>LIVE AUTONOMOUS ROLLBACK POST-MORTEMS</span>
          </div>
          <h1 className="font-display font-bold text-[clamp(2.2rem,4.2vw,3.3rem)] leading-[1.06] text-[#111214]">
            Deterministic fault recovery,{' '}
            <span className="font-serif-accent text-[clamp(2.4rem,4.5vw,3.6rem)]">documented</span>{' '}
            in milliseconds.
          </h1>
        </div>
      </section>

      <section className="band-white py-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-[1340px] mx-auto px-5 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-8"
        >
          <div className="lg:col-span-5 space-y-3">
            {incidents.length === 0 ? (
              <div className="rounded-2xl bg-[#F4F3EE] p-5 font-mono-tech text-xs text-[#7C808B]">
                Loading sandbox incidents from /v1/public/preview...
              </div>
            ) : (
              incidents.map((inc, idx) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full text-left p-5 rounded-2xl transition-colors cursor-pointer ${
                    idx === selectedIdx
                      ? 'bg-[#111214] text-white'
                      : 'bg-[#F4F3EE] text-[#111214] hover:bg-[#EAE8E3]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-tech text-[11px]">
                    <span className="text-[#FF5A1F] font-semibold flex items-center gap-1.5">
                      <AlertTriangle size={12} /> {inc.trigger_reason}
                    </span>
                    <span>{inc.rollback_ms}ms</span>
                  </div>
                  <div className="mt-2 font-display font-bold text-base">
                    {inc.device_id} · {inc.model_name}
                  </div>
                  <div
                    className={`mt-1 font-mono-tech text-xs ${
                      idx === selectedIdx ? 'text-white/70' : 'text-[#52565F]'
                    }`}
                  >
                    {inc.from_tag} -&gt; {inc.to_tag} · RAM {inc.mem_used_pct}% · Temp{' '}
                    {inc.temp_peak_c}&deg;C
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-3xl bg-[#F4F3EE] p-7 space-y-3">
              <div className="flex items-center justify-between font-mono-tech text-xs text-[#7C808B]">
                <span className="inline-flex items-center gap-1.5 text-[#111214] font-semibold">
                  <RotateCcw size={13} className="text-[#FF5A1F]" /> ROOT CAUSE REPORT
                </span>
                <span>{selected?.id || 'inc_demo'}</span>
              </div>
              <pre className="whitespace-pre-wrap font-mono-tech text-xs text-[#111214] bg-white rounded-2xl p-5 leading-relaxed">
                {selected?.postmortem_md ||
                  'Select an incident record to view generated post-mortem.'}
              </pre>
            </div>

            <div className="rounded-3xl bg-[#F4F3EE] p-7 space-y-3">
              <div className="font-mono-tech text-xs font-semibold text-[#111214]">
                ASK READ-ONLY SQL COPILOT (POST /v1/public/copilot)
              </div>
              <form onSubmit={handleAnalyze} className="flex gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-white font-mono-tech text-xs text-[#111214]"
                />
                <button type="submit" disabled={loading} className="cta-ink !py-2.5 !px-4 !text-xs">
                  <Send size={12} /> {loading ? 'Querying...' : 'Analyze'}
                </button>
              </form>
              {copilotAns && (
                <pre className="whitespace-pre-wrap font-mono-tech text-xs text-[#111214] bg-white rounded-2xl p-5 leading-relaxed">
                  {copilotAns.answer}
                </pre>
              )}
            </div>
          </div>
        </motion.div>
      </section>
    </main>
  );
}
