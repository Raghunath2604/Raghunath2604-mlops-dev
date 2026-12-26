import React, { useState } from 'react';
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
      <section className="band-stone pt-28 pb-16 border-b border-[rgba(17,18,20,0.09)]">
        <div className="max-w-[1320px] mx-auto px-5 md:px-10">
          <div className="kicker-index mb-3">
            Rollback Post-Mortems &amp; Fleet Diagnostics
          </div>
          <h1 className="hero-h font-display font-medium text-[clamp(2.25rem,3.6vw,3.1rem)] leading-[1.04] tracking-[-0.032em] text-[#111214]">
            Fault recovery documented in milliseconds.
          </h1>
        </div>
      </section>

      <section className="band-white py-16">
        <div
          className="max-w-[1320px] mx-auto px-5 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-8"
        >
          <div className="lg:col-span-5 space-y-3">
            {incidents.length === 0 ? (
              <div className="rounded-[8px] bg-[#F5F4F0] border border-[rgba(17,18,20,0.09)] p-5 font-mono-tech text-xs text-[#565A63]">
                Loading sandbox incidents from /v1/public/preview...
              </div>
            ) : (
              incidents.map((inc, idx) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full text-left p-5 rounded-[8px] border transition-colors cursor-pointer ${
                    idx === selectedIdx
                      ? 'bg-white border-[#111214] text-[#111214]'
                      : 'bg-[#FAF9F6] border-[rgba(17,18,20,0.09)] text-[#111214] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-tech text-[11px]">
                    <span className="text-[#B9380D] font-semibold flex items-center gap-1.5">
                      <AlertTriangle size={12} /> {inc.trigger_reason}
                    </span>
                    <span>{inc.rollback_ms}ms</span>
                  </div>
                  <div className="mt-2 font-display font-bold text-base">
                    {inc.device_id} · {inc.model_name}
                  </div>
                  <div className="mt-1 font-mono-tech text-xs text-[#52565F]">
                    {inc.from_tag} -&gt; {inc.to_tag} · RAM {inc.mem_used_pct}% · Temp{' '}
                    {inc.temp_peak_c}&deg;C
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-[8px] bg-[#F5F4F0] border border-[rgba(17,18,20,0.09)] p-6 space-y-4">
              <div className="flex items-center justify-between font-mono-tech text-xs text-[#565A63]">
                <span className="inline-flex items-center gap-1.5 text-[#111214] font-medium">
                  <RotateCcw size={13} className="text-[#C2410C]" /> ROOT CAUSE REPORT
                </span>
                <span>{selected?.id || 'inc_demo'}</span>
              </div>
              {selected ? (
                <div className="bg-white rounded-[6px] p-5 space-y-4 border border-[rgba(17,18,20,0.09)]">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-[6px] bg-[#FAF9F6] p-3 border border-[rgba(17,18,20,0.09)]">
                      <div className="font-mono-tech text-[10px] text-[#565A63] uppercase">Rollback Speed</div>
                      <div className="font-display font-medium text-lg text-[#135D33] tabular-nums">{selected.rollback_ms} ms</div>
                    </div>
                    <div className="rounded-[6px] bg-[#FAF9F6] p-3 border border-[rgba(17,18,20,0.09)]">
                      <div className="font-mono-tech text-[10px] text-[#565A63] uppercase">Version Shift</div>
                      <div className="font-mono-tech text-xs font-medium text-[#111214] mt-1">{selected.from_tag} -&gt; {selected.to_tag}</div>
                    </div>
                    <div className="rounded-[6px] bg-[#FAF9F6] p-3 border border-[rgba(17,18,20,0.09)]">
                      <div className="font-mono-tech text-[10px] text-[#565A63] uppercase">RAM Peak</div>
                      <div className="font-display font-medium text-lg text-[#111214] tabular-nums">{selected.mem_used_pct}%</div>
                    </div>
                    <div className="rounded-[6px] bg-[#FAF9F6] p-3 border border-[rgba(17,18,20,0.09)]">
                      <div className="font-mono-tech text-[10px] text-[#565A63] uppercase">Die Thermal</div>
                      <div className="font-display font-medium text-lg text-[#B9380D] tabular-nums">{selected.temp_peak_c}&deg;C</div>
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-black/8 pt-4">
                    {(selected.postmortem_md || '')
                      .split('\n')
                      .map((line) => line.replace(/^#{1,6}\s*/, '').replace(/^-\s*/, '').replace(/\*\*/g, '').replace(/`/g, '').trim())
                      .filter(Boolean)
                      .map((cleanLine, i) => (
                        <div key={i} className={`text-sm ${i === 0 ? 'font-display font-bold text-[#111214]' : 'text-[#4D515A] font-mono-tech text-xs'}`}>
                          {i === 0 ? cleanLine : `• ${cleanLine}`}
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl p-5 font-mono-tech text-xs text-[#565A63]">
                  Select an incident record to view diagnostic post-mortem.
                </div>
              )}
            </div>

            <div className="rounded-[8px] bg-[#F5F4F0] border border-[rgba(17,18,20,0.09)] p-6 space-y-3">
              <div className="font-mono-tech text-xs font-medium text-[#111214]">
                Ask Read-Only SQL Copilot
              </div>
              <form onSubmit={handleAnalyze} className="flex gap-2">
                <input
                  type="text"
                  aria-label="Ask read-only SQL Copilot"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="flex-1 px-3.5 h-10 rounded-[6px] bg-white border border-[rgba(17,18,20,0.12)] font-mono-tech text-xs text-[#111214]"
                />
                <button type="submit" disabled={loading} className="cta-ink !h-10 !px-4 !text-xs">
                  <Send size={12} /> {loading ? 'Querying...' : 'Analyze'}
                </button>
              </form>
              {copilotAns && (
                <pre className="whitespace-pre-wrap font-mono-tech text-xs text-[#111214] bg-white border border-[rgba(17,18,20,0.09)] rounded-[6px] p-5 leading-relaxed">
                  {copilotAns.answer}
                </pre>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
