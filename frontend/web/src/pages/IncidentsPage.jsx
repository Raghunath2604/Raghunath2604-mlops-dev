import React, { useState } from 'react';
import { Send } from 'lucide-react';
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
      <section className="bg-[#F8F9FA] pt-28 pb-12 border-b border-[#E2E8F0]">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 space-y-2">
          <h1 className="hero-h font-semibold text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.1] tracking-[-0.03em] text-[#0F172A]">
            Rollback post-mortems
          </h1>
          <p className="text-[15.5px] text-[#475569] max-w-[580px]">
            Recorded thermal, memory, and drift rollbacks from the sandbox fleet.
          </p>
        </div>
      </section>

      <section className="bg-white py-14">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-2.5">
            {incidents.length === 0 ? (
              <div className="rounded-[8px] bg-[#F8F9FA] border border-[#E2E8F0] p-5 font-mono-tech text-[12px] text-[#64748B]">
                Loading sandbox incidents...
              </div>
            ) : (
              incidents.map((inc, idx) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full text-left p-4 rounded-[8px] border transition-colors cursor-pointer ${
                    idx === selectedIdx ? 'bg-[#EFF6FF] border-[#1D4ED8]' : 'bg-white border-[#E2E8F0] hover:bg-[#F8F9FA]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-tech text-[11px]">
                    <span className="text-[#B45309] font-medium">{inc.trigger_reason}</span>
                    <span className="text-[#475569]">{inc.rollback_ms}ms</span>
                  </div>
                  <div className="mt-1.5 font-semibold text-[14.5px] text-[#0F172A]">
                    {inc.device_id} · {inc.model_name}
                  </div>
                  <div className="mt-1 font-mono-tech text-[11.5px] text-[#64748B]">
                    {inc.from_tag} -&gt; {inc.to_tag} · RAM {inc.mem_used_pct}% · {inc.temp_peak_c}°C
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-[8px] bg-[#F8F9FA] border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex items-center justify-between text-[12.5px] text-[#64748B]">
                <span className="font-semibold text-[#0F172A]">Root cause report</span>
                <span className="font-mono-tech">{selected?.id || 'inc_demo'}</span>
              </div>
              {selected ? (
                <div className="bg-white rounded-[6px] p-5 space-y-4 border border-[#E2E8F0]">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-[6px] bg-[#F8F9FA] p-3 border border-[#E2E8F0]">
                      <div className="text-[11px] text-[#64748B]">Rollback</div>
                      <div className="font-semibold text-[17px] text-[#047857] tabular-nums">{selected.rollback_ms} ms</div>
                    </div>
                    <div className="rounded-[6px] bg-[#F8F9FA] p-3 border border-[#E2E8F0]">
                      <div className="text-[11px] text-[#64748B]">Version</div>
                      <div className="font-mono-tech text-[12px] font-medium text-[#0F172A] mt-1">{selected.from_tag} -&gt; {selected.to_tag}</div>
                    </div>
                    <div className="rounded-[6px] bg-[#F8F9FA] p-3 border border-[#E2E8F0]">
                      <div className="text-[11px] text-[#64748B]">RAM peak</div>
                      <div className="font-semibold text-[17px] text-[#0F172A] tabular-nums">{selected.mem_used_pct}%</div>
                    </div>
                    <div className="rounded-[6px] bg-[#F8F9FA] p-3 border border-[#E2E8F0]">
                      <div className="text-[11px] text-[#64748B]">Die temp</div>
                      <div className="font-semibold text-[17px] text-[#B45309] tabular-nums">{selected.temp_peak_c}°C</div>
                    </div>
                  </div>
                  <div className="space-y-1.5 border-t border-[#E2E8F0] pt-4">
                    {(selected.postmortem_md || '')
                      .split('\n')
                      .map((line) => line.replace(/^#{1,6}\s*/, '').replace(/^-\s*/, '').replace(/\*\*/g, '').replace(/`/g, '').trim())
                      .filter(Boolean)
                      .map((cleanLine, i) => (
                        <div key={i} className={i === 0 ? 'font-semibold text-[14.5px] text-[#0F172A]' : 'text-[#475569] text-[13px]'}>
                          {i === 0 ? cleanLine : `• ${cleanLine}`}
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-[6px] p-5 text-[13px] text-[#64748B]">
                  Select an incident record to inspect details.
                </div>
              )}
            </div>

            <div className="rounded-[8px] bg-[#F8F9FA] border border-[#E2E8F0] p-6 space-y-3">
              <div className="font-semibold text-[14px] text-[#0F172A]">Ask read-only SQL copilot</div>
              <form onSubmit={handleAnalyze} className="flex gap-2">
                <input
                  type="text"
                  aria-label="Ask read-only SQL Copilot"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="flex-1 px-3 h-10 rounded-[6px] bg-white border border-[#CBD5E1] font-mono-tech text-[12px] text-[#0F172A]"
                />
                <button type="submit" disabled={loading} className="cta-ink !h-10 !px-4 !text-[13px]">
                  <Send size={12} /> {loading ? 'Querying...' : 'Analyze'}
                </button>
              </form>
              {copilotAns && (
                <pre className="whitespace-pre-wrap font-mono-tech text-[11.5px] text-slate-200 bg-[#0F172A] rounded-[6px] p-4 leading-relaxed">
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
