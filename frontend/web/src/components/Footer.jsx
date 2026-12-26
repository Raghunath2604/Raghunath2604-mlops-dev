import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { PRODUCT_CONFIG } from '../lib/productConfig';

export function Footer() {
  return (
    <footer className="border-t border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] pt-14 pb-10 px-5 md:px-8">
      <div className="max-w-[1200px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-10 border-b border-[#E2E8F0]">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <BrandMark size={22} />
              <span className="font-semibold text-[14.5px] tracking-[-0.02em]">mlopsde.me</span>
            </div>
            <p className="text-[13.5px] text-[#475569] leading-relaxed max-w-[260px]">
              Edge AI deployment and rollback control plane for heterogeneous silicon fleets.
            </p>
            <div className="text-[12.5px] text-[#64748B] space-y-1">
              <div>{PRODUCT_CONFIG.brand.legalEntity}</div>
              <div>{PRODUCT_CONFIG.brand.location}</div>
              <div>
                <a href={`mailto:${PRODUCT_CONFIG.brand.emails.general}`} className="text-[#1D4ED8] hover:underline">
                  {PRODUCT_CONFIG.brand.emails.general}
                </a>
              </div>
            </div>
          </div>

          <div>
            <div className="text-[12.5px] font-semibold text-[#0F172A] mb-3">Product</div>
            <ul className="space-y-2 text-[13.5px] text-[#475569]">
              <li><a href="/compiler" className="hover:text-[#0F172A]">Multi-Silicon Compiler</a></li>
              <li><a href="/workflow" className="hover:text-[#0F172A]">Architecture &amp; Flow</a></li>
              <li><a href="/benchmarks" className="hover:text-[#0F172A]">Benchmarks &amp; ROI</a></li>
              <li><a href="/incidents" className="hover:text-[#0F172A]">Incident Post-Mortems</a></li>
              <li><a href="/pricing" className="hover:text-[#0F172A]">Pricing</a></li>
              <li><a href="/dashboard" className="hover:text-[#0F172A]">Console</a></li>
            </ul>
          </div>

          <div>
            <div className="text-[12.5px] font-semibold text-[#0F172A] mb-3">Developers</div>
            <ul className="space-y-2 text-[13.5px] text-[#475569]">
              <li>
                <a
                  href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  GitHub <ArrowUpRight size={13} />
                </a>
              </li>
              <li><a href="/docs" className="hover:text-[#0F172A]">Documentation</a></li>
              <li><a href="/api-reference" className="hover:text-[#0F172A]">REST API v1</a></li>
              <li><a href="/install.sh" className="hover:text-[#0F172A]">install.sh</a></li>
              <li><a href="/faq" className="hover:text-[#0F172A]">FAQ</a></li>
              <li><a href="/status" className="hover:text-[#0F172A]">System status</a></li>
            </ul>
          </div>

          <div>
            <div className="text-[12.5px] font-semibold text-[#0F172A] mb-3">Company</div>
            <ul className="space-y-2 text-[13.5px] text-[#475569]">
              <li><a href="/use-cases/manufacturing" className="hover:text-[#0F172A]">Manufacturing</a></li>
              <li><a href="/use-cases/medical" className="hover:text-[#0F172A]">Medical imaging</a></li>
              <li><a href="/use-cases/retail" className="hover:text-[#0F172A]">Retail vision</a></li>
              <li><a href="/about" className="hover:text-[#0F172A]">About</a></li>
              <li><a href="/privacy" className="hover:text-[#0F172A]">Privacy</a></li>
              <li><a href="/terms" className="hover:text-[#0F172A]">Terms</a></li>
              <li><a href="/refunds" className="hover:text-[#0F172A]">Refunds</a></li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[12px] text-[#64748B]">
          <div>&copy; {new Date().getFullYear()} mlopsde.me &middot; Apache 2.0 Go edge agent &middot; Board photos via Wikimedia Commons (CC BY / CC BY-SA)</div>
          <div className="font-mono-tech">v0.8.0</div>
        </div>
      </div>
    </footer>
  );
}
