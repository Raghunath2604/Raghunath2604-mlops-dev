import React from 'react';
import { PRODUCT_CONFIG } from '../lib/productConfig';
import { BrandMark } from './BrandMark';

export function Footer() {
  return (
    <footer className="bg-[#0A0D12] text-[#F2F4F8] pt-16 pb-20 sm:pb-16 px-6 sm:px-8 border-t border-white/10">
      <div className="max-w-[1320px] mx-auto space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.55fr_1fr_1fr_1fr] gap-10 pb-12 border-b border-white/10 text-[14px]">
          <div className="space-y-4 min-w-0">
            <a href="/" className="inline-flex items-center gap-2.5 text-white">
              <BrandMark size={26} />
              <span className="font-display font-bold text-[19px] tracking-[-0.03em]">mlopsde.me</span>
            </a>
            <p className="text-[13.5px] text-[#B4BECC] leading-relaxed max-w-[300px]">
              Where models meet reality. Safe OTA updates, driver ABI gating, and atomic A/B rollback for physical AI fleets.
            </p>
            <code className="block font-mono-tech text-[10.5px] whitespace-nowrap text-[#FD562A] bg-[#121824] border border-white/10 px-3 py-2.5 rounded-[8px] w-fit max-w-full overflow-x-auto">
              curl -fsSL https://mlopsde.me/install.sh | sh
            </code>
          </div>

          <div className="space-y-0.5 text-[#B4BECC]">
            <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-white mb-2">Platform</div>
            <div><a href="/#solutions" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Solutions</a></div>
            <div><a href="/compiler" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Compiler</a></div>
            <div><a href="/benchmarks" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Benchmarks</a></div>
            <div><a href="/pricing" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Pricing</a></div>
            <div><a href="/vs-balena" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Compare</a></div>
            <div><a href="/docs" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Docs</a></div>
          </div>

          <div className="space-y-0.5 text-[#B4BECC]">
            <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-white mb-2">Developers</div>
            <div><a href="/docs" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Documentation</a></div>
            <div><a href="/api-reference" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">REST API v1</a></div>
            <div><a href="/install.sh" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">install.sh</a></div>
            <div><a href="/status" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">System status</a></div>
            <div><a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev" target="_blank" rel="noreferrer" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">GitHub</a></div>
          </div>

          <div className="space-y-0.5 text-[#B4BECC]">
            <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-white mb-2">Company</div>
            <div><a href="/use-cases/manufacturing" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Manufacturing</a></div>
            <div><a href="/use-cases/medical" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Medical</a></div>
            <div><a href="/use-cases/retail" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Retail</a></div>
            <div><a href="/about" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">About</a></div>
            <div className="flex flex-wrap items-center gap-x-1.5">
              <a href="/privacy" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Privacy</a><span aria-hidden="true">·</span>
              <a href="/terms" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Terms</a><span aria-hidden="true">·</span>
              <a href="/dpa" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">DPA</a><span aria-hidden="true">·</span>
              <a href="/security" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Security</a><span aria-hidden="true">·</span>
              <a href="/refunds" className="inline-flex items-center min-h-[28px] hover:text-[#FD562A] transition-colors">Refunds</a>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[12.5px] text-[#9AA4B2]">
          <span>&copy; {new Date().getFullYear()} {PRODUCT_CONFIG.brand.legalEntity}</span>
          <span>Apache 2.0 Edge Agent · v0.8.1 · {PRODUCT_CONFIG.brand.emails.general}</span>
        </div>
      </div>
    </footer>
  );
}
