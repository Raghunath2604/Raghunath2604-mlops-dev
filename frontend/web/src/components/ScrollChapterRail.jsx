import React, { useEffect, useState } from 'react';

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
      className="hidden 2xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-2.5 select-none"
    >
      {CHAPTERS.map((ch) => {
        const isCurrent = active === ch.id;
        return (
          <button
            key={ch.id}
            type="button"
            onClick={() => jump(ch.id)}
            className="group flex items-center gap-2.5 cursor-pointer py-0.5"
            aria-label={`Jump to ${ch.label}`}
          >
            <span
              className={`font-mono-tech text-[10px] tracking-wider uppercase transition-all ${
                isCurrent
                  ? 'opacity-100 text-[#111214] font-bold translate-x-0'
                  : 'opacity-0 group-hover:opacity-100 text-[#6E727C] translate-x-1 group-hover:translate-x-0'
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
