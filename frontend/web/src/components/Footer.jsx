import React from 'react';
import { ArrowUpRight } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-black/10 bg-[#EAE8E3] text-[#111214] pt-16 pb-12 px-5 md:px-10">
      <div className="max-w-[1340px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-black/10">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-[6px] bg-[#111214] grid grid-cols-2 gap-[2px] p-[5px]">
                <span className="rounded-[1px] bg-white" />
                <span className="rounded-[1px] bg-[#FF5A1F]" />
                <span className="rounded-[1px] bg-white/40" />
                <span className="rounded-[1px] bg-white" />
              </span>
              <span className="font-display font-bold text-base tracking-tight">mlopsde.me</span>
            </div>
            <p className="text-sm text-[#4D515A] leading-relaxed max-w-[280px]">
              Multi-silicon edge AI control plane: deterministic 294ms rollback, Ed25519 + bsdiff4
              LoRA delta OTA, and hardware thermal protection.
            </p>
            <div className="text-xs font-mono-tech text-[#52565F] space-y-1">
              <div>Bengaluru, India</div>
              <div>
                Direct:{' '}
                <a href="mailto:hello@mlopsde.me" className="text-[#111214] underline">
                  hello@mlopsde.me
                </a>
              </div>
            </div>
          </div>

          <div>
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#7C808B] mb-4">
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
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#7C808B] mb-4">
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
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#7C808B] mb-4">
              Beachheads &amp; Trust
            </div>
            <ul className="space-y-2.5 text-sm text-[#4D515A]">
              <li><a href="/use-cases/manufacturing" className="hover:text-[#111214]">Factory Vision Automation</a></li>
              <li><a href="/use-cases/medical" className="hover:text-[#111214]">Diagnostic Medical Carts</a></li>
              <li><a href="/use-cases/retail" className="hover:text-[#111214]">Retail &amp; Store Checkout</a></li>
              <li><a href="/status" className="hover:text-[#111214]">Live Control-Plane Status</a></li>
              <li><a href="/about" className="hover:text-[#111214]">Founder: Raghunathareddy GR</a></li>
              <li><a href="/privacy" className="hover:text-[#111214]">Privacy &amp; Terms</a></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#7C808B] font-mono-tech">
          <div>&copy; {new Date().getFullYear()} mlopsde.me &middot; Apache 2.0 Edge Agent</div>
          <div>ONNX · TensorRT · Hailo HEF · RKNN · OpenVINO · CoreML · GGUF</div>
        </div>
      </div>
    </footer>
  );
}
