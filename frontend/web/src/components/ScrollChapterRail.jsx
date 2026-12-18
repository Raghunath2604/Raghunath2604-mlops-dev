import React, { useEffect, useState } from 'react';
import { useScrolliteState } from '../lib/useScrollite';

const CHAPTERS = [
  { id: 'overview', num: '01', label: 'Overview' },
  { id: 'hardware', num: '02', label: 'Edge Silicon' },
  { id: 'compiler', num: '03', label: 'Compiler ×6' },
  { id: 'watchdog', num: '04', label: 'Watchdog' },
  { id: 'copilot', num: '05', label: 'Active Learning' },
  { id: 'verticals', num: '06', label: 'Deployments' },
  { id: 'pricing', num: '07', label: 'Pricing' },
];

export function ScrollChapterRail() {
  const [active, setActive] = useState('overview');
  const { progress, smoothVelocity } = useScrolliteState();

  useEffect(() => {
    const els = CHAPTERS.map((c) => document.getElementById(c.id)).filter(Boolean);
    if (!els.length) return undefined;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setActive(visible[0].target.id);
        }
      },
      { rootMargin: '-32% 0px -48% 0px', threshold: 0.01 }
    );

    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const jump = (id) => {
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <aside
      aria-label="Section index"
      className="hidden 2xl:flex fixed right-3.5 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-2 select-none"
    >
      <div className="mb-1 pb-2 border-b border-black/12 text-right font-mono-tech text-[9px] tracking-[0.1em] uppercase text-[#5E626C] space-y-1">
        <div>
          <span className="text-[#111214] font-bold">{String(Math.round(progress * 100)).padStart(2, '0')}%</span> INDEX
        </div>
        <div className="w-12 h-[2px] bg-black/10 overflow-hidden ml-auto">
          <div
            className="h-full bg-[#FF5A1F]"
            style={{ width: `${Math.min(100, Math.round(Math.max(4, Math.abs(smoothVelocity) * 100)))}%` }}
          />
        </div>
      </div>
      {CHAPTERS.map((ch) => {
        const isCurrent = active === ch.id;
        return (
          <button
            key={ch.id}
            type="button"
            onClick={() => jump(ch.id)}
            className="group flex items-center gap-2 cursor-pointer py-0.5"
            aria-label={`Jump to ${ch.label}`}
          >
            <span
              className={`font-mono-tech text-[9px] tracking-wider uppercase transition-all whitespace-nowrap px-1.5 py-0.5 rounded-sm ${
                isCurrent
                  ? 'opacity-100 text-[#111214] font-bold bg-[#EAE8E3]/90 translate-x-0'
                  : 'opacity-0 group-hover:opacity-100 text-[#6E727C] bg-[#EAE8E3]/85 translate-x-1 group-hover:translate-x-0'
              }`}
            >
              {ch.num} &middot; {ch.label}
            </span>
            <span
              className={`block h-[2px] rounded-full transition-all duration-200 ${
                isCurrent
                  ? 'w-6 bg-[#FF5A1F]'
                  : 'w-2.5 bg-black/20 group-hover:w-4 group-hover:bg-[#111214]'
              }`}
            />
          </button>
        );
      })}
    </aside>
  );
}
