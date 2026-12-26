import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { PRODUCT_CONFIG } from '../lib/productConfig';

export function Footer() {
  return (
    <footer className="border-t border-[rgba(17,18,20,0.09)] bg-[#F5F4F0] text-[#111214] pt-16 pb-12 px-5 md:px-10">
      <div className="max-w-[1320px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-[rgba(17,18,20,0.09)]">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <BrandMark size={24} />
              <span className="font-display font-semibold text-[15.5px] tracking-[-0.02em]">mlopsde.me</span>
            </div>
            <p className="text-sm text-[#4D515A] leading-relaxed max-w-[280px]">
              Multi-silicon edge AI control plane: {PRODUCT_CONFIG.performance.rollbackSummary}, Ed25519 + bsdiff4
              LoRA delta OTA, and hardware thermal protection.
            </p>
            <div className="text-xs font-mono-tech text-[#52565F] space-y-1">
              <div>{PRODUCT_CONFIG.brand.legalEntity}</div>
              <div>{PRODUCT_CONFIG.brand.location}</div>
              <div>
                Direct:{' '}
                <a href={`mailto:${PRODUCT_CONFIG.brand.emails.general}`} className="text-[#111214] underline">
                  {PRODUCT_CONFIG.brand.emails.general}
                </a>
              </div>
            </div>
          </div>

          <div>
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#565A63] mb-4">
              Platform
            </div>
            <ul className="space-y-2.5 text-sm text-[#4D515A]">
              <li><a href="/compiler" className="hover:text-[#111214]">Multi-Silicon Compiler</a></li>
              <li><a href="/benchmarks" className="hover:text-[#111214]">Silicon Benchmarks &amp; ROI</a></li>
              <li><a href="/incidents" className="hover:text-[#111214]">Incident Post-Mortems</a></li>
              <li><a href="/pricing" className="hover:text-[#111214]">Pricing ($0 — $499+)</a></li>
              <li><a href="/dashboard" className="hover:text-[#111214]">Fleet Control Console</a></li>
            </ul>
          </div>

          <div>
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#565A63] mb-4">
              Open Source &amp; Docs
            </div>
            <ul className="space-y-2.5 text-sm text-[#4D515A]">
              <li>
                <a
                  href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#111214]"
                >
                  GitHub (Apache 2.0) <ArrowUpRight size={13} />
                </a>
              </li>
              <li><a href="/install.sh" className="hover:text-[#111214]">Verifier Script (install.sh)</a></li>
              <li><a href="/docs" className="hover:text-[#111214]">Quickstart &amp; CLI Docs</a></li>
              <li><a href="/api-reference" className="hover:text-[#111214]">REST API v1 Reference</a></li>
              <li><a href="/faq" className="hover:text-[#111214]">Engineering FAQ</a></li>
            </ul>
          </div>

          <div>
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#565A63] mb-4">
              Beachheads &amp; Trust
            </div>
            <ul className="space-y-2.5 text-sm text-[#4D515A]">
              <li><a href="/use-cases/manufacturing" className="hover:text-[#111214]">Factory Vision Automation</a></li>
              <li><a href="/use-cases/medical" className="hover:text-[#111214]">Diagnostic Medical Carts</a></li>
              <li><a href="/use-cases/retail" className="hover:text-[#111214]">Retail &amp; Store Checkout</a></li>
              <li><a href="/status" className="hover:text-[#111214]">Live Control-Plane Status</a></li>
              <li><a href="/about" className="hover:text-[#111214]">Founder: {PRODUCT_CONFIG.brand.founder}</a></li>
              <li><a href="/privacy" className="hover:text-[#111214]">Privacy Policy</a></li>
              <li><a href="/terms" className="hover:text-[#111214]">Terms of Service</a></li>
              <li><a href="/refunds" className="hover:text-[#111214]">Refund &amp; Cancellation</a></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#565A63] font-mono-tech">
          <div>&copy; {new Date().getFullYear()} mlopsde.me &middot; Apache 2.0 Edge Agent</div>
          <div>ONNX · TensorRT · Hailo HEF · RKNN · OpenVINO · CoreML · GGUF</div>
        </div>
      </div>
    </footer>
  );
}
