import React from 'react';
import { ArrowRight } from 'lucide-react';
import { PRODUCT_CONFIG } from '../lib/productConfig';

const TARGET_INDEX = [
  { name: 'NVIDIA Jetson', desc: 'Orin / NX / Nano · TensorRT 10 & CUDA 12', href: '/compiler' },
  { name: 'Hailo-8 / 8L', desc: 'Raspberry Pi 5 AI Kit · HailoRT Dataflow HEF', href: '/compiler' },
  { name: 'Rockchip RK3588', desc: 'Tri-core 6 TOPS NPU · RKNN-Toolkit2 INT8', href: '/compiler' },
  { name: 'OpenVINO / CoreML', desc: 'Intel Core/Arc IR & Apple Neural Engine', href: '/benchmarks' },
  { name: 'GGUF + LoRA Deltas', desc: 'llama.cpp quantized SLMs · 14.2 MB bsdiff4 patches', href: '/workflow' },
];

export function Footer() {
  return (
    <footer className="bg-[#0D0F12] text-[#F1EFE8] pt-20 pb-12 px-5 sm:px-8 md:px-10 border-t border-white/10">
      <div className="max-w-[1360px] mx-auto space-y-16">
        {/* Harbinger Industries oversized hairline target index */}
        <div>
          <div className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#B8BBC2] pb-4">
            ■ Target Platforms
          </div>
          <div className="border-t border-white/15 divide-y divide-white/15">
            {TARGET_INDEX.map((row) => (
              <a
                key={row.name}
                href={row.href}
                className="group py-5 flex items-center justify-between gap-4 hover:bg-white/[0.03] px-1 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-8">
                  <span className="font-normal text-[clamp(1.35rem,2.4vw,2rem)] tracking-[-0.025em] text-[#F1EFE8]">
                    {row.name}
                  </span>
                  <span className="font-serif-editorial text-[14.5px] text-[#C9CDD4]">
                    {row.desc}
                  </span>
                </div>
                <ArrowRight size={18} className="text-[#C9CDD4] group-hover:text-[#F1EFE8] group-hover:translate-x-1 transition-all shrink-0" />
              </a>
            ))}
          </div>
        </div>

        {/* Clean 4-column index */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10 pb-12 border-b border-white/12 text-[13.5px]">
          <div className="col-span-2 md:col-span-1 space-y-3">
            <div className="font-medium text-[15px] tracking-[-0.02em]">mlopsde.me</div>
            <p className="font-serif-editorial text-[14px] text-[#C9CDD4] leading-relaxed max-w-[240px]">
              Multi-silicon edge deployment and autonomous rollback infrastructure, engineered in Bengaluru.
            </p>
            <a href={`mailto:${PRODUCT_CONFIG.brand.emails.general}`} className="inline-block font-mono-tech text-[11.5px] text-[#F1EFE8] hover:text-white underline underline-offset-4 decoration-white/40">
              {PRODUCT_CONFIG.brand.emails.general}
            </a>
            <code className="block font-mono-tech text-[10.5px] text-[#C9CDD4] border border-white/15 px-2.5 py-1.5 w-fit">
              curl -fsSL https://mlopsde.me/install.sh | sh
            </code>
          </div>

          <div className="space-y-2.5 text-[#D1D5DB]">
            <div className="font-mono-tech text-[10.5px] uppercase tracking-[0.12em] text-[#A8ADB8] mb-3">Platform</div>
            <div><a href="/compiler" className="hover:text-[#F1EFE8]">Compiler</a></div>
            <div><a href="/workflow" className="hover:text-[#F1EFE8]">Architecture</a></div>
            <div><a href="/benchmarks" className="hover:text-[#F1EFE8]">Benchmarks</a></div>
            <div><a href="/incidents" className="hover:text-[#F1EFE8]">Post-mortems</a></div>
            <div><a href="/pricing" className="hover:text-[#F1EFE8]">Pricing</a></div>
          </div>

          <div className="space-y-2.5 text-[#D1D5DB]">
            <div className="font-mono-tech text-[10.5px] uppercase tracking-[0.12em] text-[#A8ADB8] mb-3">Developers</div>
            <div><a href="/docs" className="hover:text-[#F1EFE8]">Documentation</a></div>
            <div><a href="/api-reference" className="hover:text-[#F1EFE8]">REST API v1</a></div>
            <div><a href="/install.sh" className="hover:text-[#F1EFE8]">install.sh</a></div>
            <div><a href="/status" className="hover:text-[#F1EFE8]">System status</a></div>
            <div><a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev" target="_blank" rel="noreferrer" className="hover:text-[#F1EFE8]">GitHub</a></div>
          </div>

          <div className="space-y-2.5 text-[#D1D5DB]">
            <div className="font-mono-tech text-[10.5px] uppercase tracking-[0.12em] text-[#A8ADB8] mb-3">Company</div>
            <div><a href="/use-cases/manufacturing" className="hover:text-[#F1EFE8]">Manufacturing</a></div>
            <div><a href="/use-cases/medical" className="hover:text-[#F1EFE8]">Medical</a></div>
            <div><a href="/use-cases/retail" className="hover:text-[#F1EFE8]">Retail</a></div>
            <div><a href="/about" className="hover:text-[#F1EFE8]">About</a></div>
            <div><a href="/privacy" className="hover:text-[#F1EFE8]">Privacy</a> · <a href="/terms" className="hover:text-[#F1EFE8]">Terms</a></div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 font-mono-tech text-[11px] text-[#A8ADB8]">
          <span>&copy; {new Date().getFullYear()} {PRODUCT_CONFIG.brand.legalEntity}</span>
          <span>Apache 2.0 Edge Agent · v0.8.1 · Wikimedia Commons CC BY/BY-SA board photos</span>
        </div>
      </div>
    </footer>
  );
}
