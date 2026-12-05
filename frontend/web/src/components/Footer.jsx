import React from 'react';
import { ArrowUpRight } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-[rgba(17,18,20,0.09)] bg-[#FAF9F6] text-[#111214] pt-16 pb-12 px-4 md:px-8">
      <div className="max-w-[1260px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-[rgba(17,18,20,0.08)]">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[#111214] grid grid-cols-2 gap-[3px] p-[6px]">
                <span className="rounded-[1px] bg-white" />
                <span className="rounded-[1px] bg-[#FF5A1F]" />
                <span className="rounded-[1px] bg-white/40" />
                <span className="rounded-[1px] bg-white" />
              </span>
              <span className="font-display font-bold text-base tracking-tight">mlopsde.me</span>
            </div>
            <p className="text-sm text-[#4D515A] leading-relaxed max-w-[280px]">
              Multi-silicon edge AI control plane: deterministic 294ms rollback, Ed25519 + bsdiff4
              LoRA delta OTA, and hardware-native thermal protection.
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
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#828690] mb-4">
              Platform
            </div>
            <ul className="space-y-2.5 text-sm text-[#4D515A]">
              <li><a href="/compiler.html" className="hover:text-[#111214]">Multi-Silicon Compiler</a></li>
              <li><a href="/benchmarks.html" className="hover:text-[#111214]">Silicon Benchmarks & ROI</a></li>
              <li><a href="/incidents.html" className="hover:text-[#111214]">Incident Post-Mortems</a></li>
              <li><a href="/pricing.html" className="hover:text-[#111214]">Pricing ($0 — $499+)</a></li>
              <li><a href="/dashboard.html" className="hover:text-[#111214]">Fleet Control Console</a></li>
            </ul>
          </div>

          <div>
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#828690] mb-4">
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
              <li><a href="/docs.html" className="hover:text-[#111214]">Quickstart &amp; CLI Docs</a></li>
              <li><a href="/api-reference.html" className="hover:text-[#111214]">REST API v1 Reference</a></li>
              <li><a href="/faq.html" className="hover:text-[#111214]">Engineering FAQ</a></li>
            </ul>
          </div>

          <div>
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#828690] mb-4">
              Beachheads &amp; Trust
            </div>
            <ul className="space-y-2.5 text-sm text-[#4D515A]">
              <li><a href="/use-cases/manufacturing.html" className="hover:text-[#111214]">Factory Vision Automation</a></li>
              <li><a href="/#verticals" className="hover:text-[#111214]">Drones &amp; Field Robotics</a></li>
              <li><a href="/status.html" className="hover:text-[#111214]">Live Control-Plane Status</a></li>
              <li><a href="/about.html" className="hover:text-[#111214]">Founder: Raghunathareddy GR</a></li>
              <li><a href="/privacy.html" className="hover:text-[#111214]">Privacy &amp; Terms</a></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#828690] font-mono-tech">
          <div>&copy; {new Date().getFullYear()} mlopsde.me &middot; Apache 2.0 Edge Agent</div>
          <div>ONNX · TensorRT · Hailo HEF · RKNN · OpenVINO · CoreML · GGUF</div>
        </div>
      </div>
    </footer>
  );
}
