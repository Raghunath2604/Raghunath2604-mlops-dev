import React from 'react';
import { ArrowDown } from 'lucide-react';

const LEDGER_ITEMS = [
  { metric: '99.77%', caption: 'Host ONNX BSDIFF40 delta saved (105,140 B -> 241 B; 7.32% zip .pt).' },
  { metric: '<300ms', caption: 'Atomic A/B slot rollback target (physical board CSVs pending).' },
  { metric: '4.5 MB', caption: 'Static CGO-free Go daemon compressed archive (.tar.gz, v0.8.1).' },
  { metric: '6', caption: 'Heterogeneous silicon targets managed from one manifest.' },
];

export function HeroSection({ sessionUser = null }) {
  return (
    <>
      <section
        id="overview"
        data-testid="hero-media-frame"
        className="relative bg-[#0D0F12] text-[#F1EFE8] min-h-[580px] h-[78svh] max-h-[710px] w-full overflow-hidden flex flex-col justify-end"
      >
        {/* Full-bleed dark CNC anodized hardware macro photograph */}
        <img
          src="/hero-obsidian-v6.webp"
          srcSet="/hero-obsidian-v6-800.webp 800w, /hero-obsidian-v6.webp 1344w"
          sizes="100vw"
          alt="Matte-black CNC-machined anodized aluminum edge AI compute chassis on dark basalt stone"
          width="1344"
          height="756"
          fetchPriority="high"
          decoding="sync"
          className="absolute inset-0 w-full h-full object-cover object-right md:object-center"
        />

        {/* Subtle editorial scrim preserving hardware detail while guaranteeing crisp AA contrast */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(10,12,15,0.9) 0%, rgba(10,12,15,0.62) 44%, rgba(10,12,15,0.12) 100%), linear-gradient(180deg, rgba(10,12,15,0.48) 0%, rgba(10,12,15,0.05) 38%, rgba(10,12,15,0.88) 100%)',
          }}
        />

        {/* Monumental silent lockup (a16z / Harbinger / Applied Intuition restraint) */}
        <div className="relative z-10 max-w-[1360px] w-full mx-auto px-5 sm:px-8 md:px-10 pb-12 sm:pb-16 pt-28 flex flex-col md:flex-row md:items-end justify-between gap-10">
          <div className="max-w-[680px] space-y-6">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#F1EFE8]/72">
              {sessionUser
                ? `WORKSPACE · ${String(sessionUser.tier || 'starter').toUpperCase()}`
                : 'EDGE CONTROL PLANE · V0.8.1 · APACHE 2.0'}
            </div>

            <h1 className="hero-h font-normal text-[clamp(2.65rem,5.2vw,4.5rem)] leading-[1.03] tracking-[-0.032em] text-[#F1EFE8]">
              <span className="block">Physical AI runs</span>
              <span className="block">where the cloud</span>
              <span className="block">cannot.</span>
            </h1>

            <div className="flex flex-wrap items-center gap-x-8 gap-y-4 pt-2">
              <a
                href={sessionUser ? '/dashboard' : '/login'}
                className="arrow-link text-[#F1EFE8]"
              >
                <span>{sessionUser ? 'Open workspace' : 'Deploy first node'}</span>
                <span className="arrow-line" aria-hidden="true" />
              </a>
              <a
                href="#film"
                className="text-[13.5px] text-[#F1EFE8]/78 hover:text-[#F1EFE8] transition-colors"
              >
                Watch product film
              </a>
            </div>
          </div>

          <a
            href="#silicon"
            className="hidden md:inline-flex items-center gap-4 font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#F1EFE8]/70 hover:text-[#F1EFE8] transition-colors shrink-0 pb-1"
            aria-label="Scroll to supported hardware"
          >
            <span>01 / 06</span>
            <span className="w-8 h-px bg-[#F1EFE8]/35" aria-hidden="true" />
            <span>Scroll</span>
            <ArrowDown size={13} />
          </a>
        </div>
      </section>

      {/* Band 2 — Archival Bone Swiss Ledger (General Catalyst style, 0px hairlines) */}
      <section className="bg-[#F1EFE8] text-[#0D0F12] border-b border-[rgba(13,15,18,0.16)]">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 py-8 md:py-9 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[rgba(13,15,18,0.14)]">
          {LEDGER_ITEMS.map((item, idx) => (
            <div
              key={item.metric}
              className={`${idx % 2 === 1 ? 'pl-5 lg:pl-8' : ''} ${idx > 0 ? 'lg:pl-8' : ''} ${idx < 3 ? 'lg:pr-8' : ''} ${idx >= 2 ? 'pt-6 lg:pt-0' : 'pb-6 lg:pb-0'}`}
            >
              <div className="font-normal text-[clamp(2rem,3vw,2.65rem)] leading-none tracking-[-0.03em] text-[#0D0F12] tabular-nums">
                {item.metric}
              </div>
              <p className="font-serif-editorial text-[14.5px] leading-[1.45] text-[#3F434A] mt-3 max-w-[230px]">
                {item.caption}
              </p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
