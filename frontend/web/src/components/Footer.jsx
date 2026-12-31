import React from 'react';
import { PRODUCT_CONFIG } from '../lib/productConfig';

export function Footer() {
  return (
    <footer className="bg-[#1F2227] text-white pt-16 pb-20 sm:pb-16 px-5 sm:px-8 border-t border-white/10">
      <div className="max-w-[1320px] mx-auto space-y-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10 pb-12 border-b border-white/10 text-[14px]">
          <div className="col-span-2 md:col-span-1 space-y-4">
            <div className="font-bold text-[18px] tracking-[-0.03em] text-white">mlopsde.me</div>
            <p className="text-[13.5px] text-[#B8BEC8] leading-relaxed max-w-[260px]">
              Safe OTA updates, driver ABI gating, and atomic A/B rollback for physical AI fleets. Engineered in Bengaluru.
            </p>
            <code className="block font-mono-tech text-[10.5px] whitespace-nowrap overflow-x-auto max-w-full text-[#F5B700] bg-black/35 px-3 py-2 rounded-[6px] w-fit">
              curl -fsSL https://mlopsde.me/install.sh | sh
            </code>
          </div>

          <div className="space-y-2.5 text-[#C9CDD4]">
            <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-white mb-3">Platform</div>
            <div><a href="/#solutions" className="hover:text-[#F5B700]">Solutions</a></div>
            <div><a href="/compiler" className="hover:text-[#F5B700]">Compiler</a></div>
            <div><a href="/workflow" className="hover:text-[#F5B700]">Architecture</a></div>
            <div><a href="/benchmarks" className="hover:text-[#F5B700]">Benchmarks</a></div>
            <div><a href="/pricing" className="hover:text-[#F5B700]">Pricing</a></div>
          </div>

          <div className="space-y-2.5 text-[#C9CDD4]">
            <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-white mb-3">Developers</div>
            <div><a href="/docs" className="hover:text-[#F5B700]">Documentation</a></div>
            <div><a href="/api-reference" className="hover:text-[#F5B700]">REST API v1</a></div>
            <div><a href="/install.sh" className="hover:text-[#F5B700]">install.sh</a></div>
            <div><a href="/status" className="hover:text-[#F5B700]">System status</a></div>
            <div><a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev" target="_blank" rel="noreferrer" className="hover:text-[#F5B700]">GitHub</a></div>
          </div>

          <div className="space-y-2.5 text-[#C9CDD4]">
            <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-white mb-3">Company</div>
            <div><a href="/use-cases/manufacturing" className="hover:text-[#F5B700]">Manufacturing</a></div>
            <div><a href="/use-cases/medical" className="hover:text-[#F5B700]">Medical</a></div>
            <div><a href="/use-cases/retail" className="hover:text-[#F5B700]">Retail</a></div>
            <div><a href="/about" className="hover:text-[#F5B700]">About</a></div>
            <div>
              <a href="/privacy" className="hover:text-[#F5B700]">Privacy</a> ·{' '}
              <a href="/terms" className="hover:text-[#F5B700]">Terms</a> ·{' '}
              <a href="/refunds" className="hover:text-[#F5B700]">Refunds</a>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[12.5px] text-[#9EA4B0]">
          <span>&copy; {new Date().getFullYear()} {PRODUCT_CONFIG.brand.legalEntity}</span>
          <span>Apache 2.0 Edge Agent · v0.8.1 · {PRODUCT_CONFIG.brand.emails.general}</span>
        </div>
      </div>
    </footer>
  );
}
