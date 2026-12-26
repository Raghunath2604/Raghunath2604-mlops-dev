import React, { useEffect, useRef, useState } from 'react';
import { runCopilotQuery } from '../lib/api';
import { LoadingSpinner } from './uiFeedback';

const PRESETS = [
  'Show RK3588 boards running firmware <2.1 with >5% drift',
  'Summarize recent rollback incidents and hard examples',
  'List active fleet nodes and drift scores',
];

export function CopilotActiveLearningFrame({ preview }) {
  const ref = useRef(null);
  const [question, setQuestion] = useState(PRESETS[0]);
  const [resp, setResp] = useState({ answer: 'Read-only PostgreSQL view ready (SELECT-only, LIMIT 100, 2000ms timeout).' });
  const [loading, setLoading] = useState(false);

  const ask = async (q = question) => {
    setLoading(true);
    try { setResp(await runCopilotQuery(q)); } catch (err) { setResp({ answer: err.message }); } finally { setLoading(false); }
  };

  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver !== 'function') return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { ask(PRESETS[0]); io.disconnect(); }
    }, { rootMargin: '250px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  const examples = preview?.hard_examples || [];

  return (
    <section ref={ref} id="copilot" className="bg-[#F1EFE8] text-[#0D0F12] py-16 md:py-24 border-b border-[rgba(13,15,18,0.14)]">
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-6 space-y-4">
          <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#595E67]">
            ■ Read-Only SQL Diagnostics
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => { setQuestion(q); ask(q); }}
                className={`seg-inline text-left px-2.5 py-1.5 text-[11.5px] border cursor-pointer ${
                  question === q ? 'bg-[#0D0F12] border-[#0D0F12] text-[#F1EFE8]' : 'bg-transparent border-[rgba(13,15,18,0.22)] text-[#3F434A] hover:border-[#0D0F12]'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); ask(question); }} className="flex gap-2">
            <input
              id="copilot-query-input"
              name="copilot_query"
              type="text"
              aria-label="Ask fleet SQL copilot"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="flex-1 px-3 h-10 bg-white border border-[rgba(13,15,18,0.24)] font-mono-tech text-[12px] text-[#0D0F12] focus:outline-none focus:border-[#0D0F12]"
            />
            <button type="submit" disabled={loading} className="cta-primary !h-10 !px-5">
              {loading && <LoadingSpinner />}
              Query
            </button>
          </form>
          <pre className="bg-[#0D0F12] text-[#E5E7EB] font-mono-tech text-[11.5px] leading-relaxed p-5 overflow-x-auto min-h-[140px] whitespace-pre-wrap">
            {String(resp?.answer || '').replace(/`/g, '')}
          </pre>
        </div>

        <div className="lg:col-span-6 space-y-4">
          <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#595E67]">
            ■ 500 MB Wi-Fi Hard-Example Ring
          </div>
          <p className="font-serif-editorial text-[15.5px] text-[#3F434A] leading-relaxed">
            Anomalous frames deduplicate via 64-bit pHash inside a local SQLite WAL buffer while on
            metered cellular links, syncing to S3 or Hugging Face once docked on Wi-Fi.
          </p>
          <div className="border-t border-[rgba(13,15,18,0.2)] divide-y divide-[rgba(13,15,18,0.12)]">
            {examples.slice(0, 4).map((ex) => (
              <div key={ex.id} className="py-3 flex items-center justify-between gap-2 font-mono-tech text-[11.5px]">
                <div className="min-w-0">
                  <div className="text-[#0D0F12] font-medium truncate">{ex.device_id} · pHash {ex.phash}</div>
                  <div className="text-[#595E67] truncate">{ex.model_name} ({ex.model_tag}) · KL {(ex.kl_score || 0).toFixed(2)}</div>
                </div>
                <span className="text-[#3F434A] shrink-0">{ex.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
