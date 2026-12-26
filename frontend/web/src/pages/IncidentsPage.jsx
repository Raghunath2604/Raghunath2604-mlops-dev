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
      <section className="bg-[#0D0F12] text-[#F1EFE8] pt-32 pb-14 border-b border-white/12">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 space-y-4">
          <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#B8BBC2]">
            ■ Incidents · Post-Mortems
          </div>
          <h1 className="hero-h font-normal text-[clamp(2.25rem,3.8vw,3.35rem)] leading-[1.05] tracking-[-0.03em] text-[#F1EFE8]">
            Rollback records.
          </h1>
          <p className="font-serif-editorial text-[16.5px] text-[#C9CDD4] max-w-[580px] leading-[1.55]">
            Recorded thermal, unified RAM, and KL divergence rollbacks from the sandbox fleet.
          </p>
        </div>
      </section>

      <section className="bg-[#F1EFE8] text-[#0D0F12] py-14">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 divide-y divide-[rgba(13,15,18,0.14)] border-t border-b border-[rgba(13,15,18,0.22)]">
            {incidents.length === 0 ? (
              <div className="py-8 font-mono-tech text-[12px] text-[#595E67]">
                Loading sandbox incidents...
              </div>
            ) : (
              incidents.map((inc, idx) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full text-left py-4 px-4 transition-colors cursor-pointer ${
                    idx === selectedIdx
                      ? 'bg-[#0D0F12] text-[#F1EFE8]'
                      : 'bg-white text-[#0D0F12] hover:bg-[#F7F6F1]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-tech text-[11px]">
                    <span className={idx === selectedIdx ? 'text-[#F59E0B]' : 'text-[#9A5B0A] font-medium'}>
                      {inc.trigger_reason}
                    </span>
                    <span className={idx === selectedIdx ? 'text-[#B8BBC2]' : 'text-[#595E67]'}>
                      {inc.rollback_ms}ms
                    </span>
                  </div>
                  <div className={`mt-1.5 font-medium text-[14.5px] ${idx === selectedIdx ? 'text-[#F1EFE8]' : 'text-[#0D0F12]'}`}>
                    {inc.device_id} · {inc.model_name}
                  </div>
                  <div className={`mt-1 font-mono-tech text-[11.5px] ${idx === selectedIdx ? 'text-[#B8BBC2]' : 'text-[#595E67]'}`}>
                    {inc.from_tag} -&gt; {inc.to_tag} · RAM {inc.mem_used_pct}% · {inc.temp_peak_c}°C
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-[rgba(13,15,18,0.18)]">
              <div className="flex items-center justify-between px-6 py-3.5 border-b border-[rgba(13,15,18,0.14)] bg-[#F7F6F1]">
                <span className="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#0D0F12]">Root cause report</span>
                <span className="font-mono-tech text-[11px] text-[#595E67]">{selected?.id || 'inc_demo'}</span>
              </div>
              {selected ? (
                <div className="p-6 space-y-6">
                  <div className="grid grid-cols-2 sm:grid-cols-4 border border-[rgba(13,15,18,0.14)] divide-y sm:divide-y-0 sm:divide-x divide-[rgba(13,15,18,0.14)] bg-[#F7F6F1]">
                    <div className="p-3.5">
                      <div className="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[#595E67]">Rollback</div>
                      <div className="font-normal text-[18px] text-[#147A53] mt-1 tabular-nums">{selected.rollback_ms} ms</div>
                    </div>
                    <div className="p-3.5">
                      <div className="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[#595E67]">Version</div>
                      <div className="font-mono-tech text-[12px] text-[#0D0F12] mt-1.5">{selected.from_tag} -&gt; {selected.to_tag}</div>
                    </div>
                    <div className="p-3.5">
                      <div className="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[#595E67]">RAM peak</div>
                      <div className="font-normal text-[18px] text-[#0D0F12] mt-1 tabular-nums">{selected.mem_used_pct}%</div>
                    </div>
                    <div className="p-3.5">
                      <div className="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[#595E67]">Die temp</div>
                      <div className="font-normal text-[18px] text-[#9A5B0A] mt-1 tabular-nums">{selected.temp_peak_c}°C</div>
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-[rgba(13,15,18,0.14)] pt-5">
                    {(selected.postmortem_md || '')
                      .split('\n')
                      .map((line) => line.replace(/^#{1,6}\s*/, '').replace(/^-\s*/, '').replace(/\*\*/g, '').replace(/`/g, '').trim())
                      .filter(Boolean)
                      .map((cleanLine, i) => (
                        <div key={i} className={i === 0 ? 'font-medium text-[15px] text-[#0D0F12]' : 'text-[#3F434A] text-[13.5px] leading-[1.55]'}>
                          {i === 0 ? cleanLine : `— ${cleanLine}`}
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-[13.5px] text-[#595E67]">
                  Select an incident record to inspect details.
                </div>
              )}
            </div>

            <div className="bg-white border border-[rgba(13,15,18,0.18)] p-6 space-y-4">
              <div className="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#0D0F12]">Ask read-only SQL copilot</div>
              <form onSubmit={handleAnalyze} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  aria-label="Ask read-only SQL Copilot"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="flex-1 px-3 h-10 rounded-[2px] bg-[#F7F6F1] border border-[rgba(13,15,18,0.22)] font-mono-tech text-[12px] text-[#0D0F12]"
                />
                <button type="submit" disabled={loading} className="cta-primary !h-10 !px-5 !text-[13px]">
                  <Send size={12} /> {loading ? 'Querying...' : 'Analyze'}
                </button>
              </form>
              {copilotAns && (
                <pre className="whitespace-pre-wrap font-mono-tech text-[11.5px] text-[#E5E7EB] bg-[#0D0F12] p-4 leading-relaxed">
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
