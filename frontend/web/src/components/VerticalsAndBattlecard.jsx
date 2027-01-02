import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useInViewOnce, useReducedMotion } from '../lib/useScrollMotion';

const INDUSTRIES = [
  {
    id: 'manufacturing',
    label: 'Industrial Vision',
    title: 'Factory Quality Inspection',
    desc: 'Deploy defect-detection models on air-gapped PoE LANs across Jetson Orin and RK3588. Atomic slot rollback keeps conveyor lines running if a bad update triggers drift.',
    video: '/videos/ch2-delta.mp4?v=2',
    image: '/factory-editorial-v6.webp',
    alt: 'Industrial optical vision camera mounted on an aluminum factory gantry inspecting a PCB assembly line',
    href: '/use-cases/manufacturing',
  },
  {
    id: 'drones',
    label: 'Autonomous Drones',
    title: 'UAV & Field Robotics Fleets',
    desc: 'Built for metered LTE and satcom links. Ship compact BSDIFF40 binary deltas with delta-to-full fallback and buffer telemetry offline in SQLite WAL until docking.',
    video: '/videos/ch3-rollback.mp4?v=2',
    image: '/field-compute-v6.webp',
    alt: 'Rugged CNC aluminum autonomous robotics field compute enclosure on dark concrete surface',
    href: '/benchmarks',
  },
  {
    id: 'medical',
    label: 'Medical Edge Carts',
    title: 'Diagnostic Imaging Systems',
    desc: 'Keep patient frames local on device with zero cloud inference dependency, Ed25519-signed artifacts, and exportable SHA-256 hash-chained audit logs.',
    image: '/use-cases/medical-real.webp',
    alt: 'Precision medical diagnostic edge compute system',
    href: '/use-cases/medical',
  },
  {
    id: 'retail',
    label: 'Smart Retail Analytics',
    title: 'Multi-Site Edge Cameras',
    desc: 'Orchestrate staged canary rollouts across store sites from one console, gating rollouts on driver/ABI compatibility before devices download a single byte.',
    image: '/use-cases/retail-real.webp',
    alt: 'Multi-site retail vision camera deployment',
    href: '/use-cases/retail',
  },
];

const COMPARISON_ROWS = [
  { capability: 'Compile Once, Deploy Anywhere', mlops: 'TensorRT, Hailo HEF, RKNN, OpenVINO, CoreML + GGUF', aws: 'ONNX / Neo partial', ei: 'MCU / EON focus', wb: 'Experiment tracking only' },
  { capability: 'Local Fault Recovery', mlops: 'Atomic A/B Rollback (<300ms target, zero cloud)', aws: 'Manual fleet re-deploy', ei: 'Device reboot required', wb: 'No device daemon' },
  { capability: 'OTA Binary Transfer', mlops: 'BSDIFF40 Delta (99.77% on uncompressed ONNX) + fallback', aws: 'Full artifact pulls', ei: 'Full firmware image', wb: 'No delta patching' },
  { capability: 'Cryptographic Verification', mlops: 'Ed25519 Signed Manifests + CycloneDX 1.5 SBOM', aws: 'IAM / S3 presigned', ei: 'Cloud build token', wb: 'Artifact hashes only' },
  { capability: 'Unified Vision + SLM Lifecycle', mlops: 'ONNX + GGUF (Qwen 2.5, Phi-3.5) + LoRA Swap', aws: 'Separate containers', ei: 'Classifier / keyword only', wb: 'Cloud training focus' },
  { capability: 'Driver / BSP ABI Preflight', mlops: 'L4T, CUDA, Kernel, Hailo & RKNN check pre-download', aws: 'Manual checks', ei: 'N/A', wb: 'None' },
];

export function VerticalsAndBattlecard() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [userPicked, setUserPicked] = useState(false);
  const headRef = useRef(null);
  const headIn = useInViewOnce(headRef);
  const reduced = useReducedMotion();
  const current = INDUSTRIES[activeIdx];

  // Auto-cycle like Atomberg (5.5s) until user clicks manually
  useEffect(() => {
    if (reduced || userPicked) return undefined;
    const id = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % INDUSTRIES.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [reduced, userPicked]);

  return (
    <>
      {/* 1. Pure White Interactive Industries Split w/ live looping left <video> (Atomberg pattern) */}
      <section id="verticals" className="bg-white text-[#0D0F12] py-24 md:py-28">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            <div className="lg:col-span-6">
              <div className="rounded-[24px] overflow-hidden bg-[#0F141E] relative h-[420px] sm:h-[520px] lg:h-[580px]">
                {/* Keep all 4 images mounted so tab cycling never re-requests media */}
                {INDUSTRIES.map((item, idx) => {
                  const isActive = idx === activeIdx;
                  return (
                    <img
                      key={item.id}
                      src={item.image}
                      alt={isActive ? item.alt : ''}
                      aria-hidden={!isActive}
                      width="1280"
                      height="720"
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
                      style={{ opacity: isActive ? 1 : 0 }}
                    />
                  );
                })}
                {!reduced && current.video && (
                  <video
                    key={current.video}
                    src={current.video}
                    poster={current.image}
                    width="1280"
                    height="540"
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="metadata"
                    disablePictureInPicture
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                )}
              </div>
            </div>

            <div ref={headRef} className="lg:col-span-6 space-y-10">
              <h2 className="font-display font-bold text-[clamp(2.1rem,3.4vw,3rem)] leading-[1.12] tracking-[-0.025em] text-[#0D0F12]">
                Powering edge AI across{' '}
                <span className={`brand-pill brand-pill-anim ${headIn ? 'is-visible' : ''}`}>industries.</span>
              </h2>

              <div role="tablist" aria-label="Deployment industries" className="space-y-1">
                {INDUSTRIES.map((item, idx) => {
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => { setUserPicked(true); setActiveIdx(idx); }}
                      className={`w-full text-left pl-6 py-4 border-l-[3px] transition-all cursor-pointer bg-transparent active:scale-[0.99] ${
                        isActive ? 'border-[#FD562A]' : 'border-[#E2E6EC] hover:border-[#9AA4B2]'
                      }`}
                    >
                      <div className={`text-[20px] font-medium tracking-[-0.015em] ${isActive ? 'text-[#0D0F12] font-semibold' : 'text-[#646E7E]'}`}>
                        {item.label}
                      </div>
                      {isActive && (
                        <div className="mt-2.5 space-y-3">
                          <p className="text-[15px] leading-[1.55] text-[#475060] max-w-[460px]">
                            {item.desc}
                          </p>
                          <a href={item.href} className="inline-flex items-center min-h-[28px] gap-1.5 text-[13.5px] font-semibold text-[#0D0F12] hover:text-[#B83210] transition-colors">
                            <span>Explore {item.title}</span>
                            <ArrowRight size={14} />
                          </a>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. Clean Borderless Horizontal Comparison Ledger (preserves #comparison Playwright contract) */}
          <div id="comparison" className="space-y-6 pt-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[#0D0F12]/15">
              <h2 className="font-display font-bold text-[clamp(1.75rem,2.6vw,2.25rem)] tracking-[-0.025em] text-[#0D0F12]">
                Platform Comparison
              </h2>
              <span className="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#666B75]">
                Documented capabilities · v0.8.1
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#0D0F12]/15 font-mono-tech text-[10.5px] uppercase tracking-[0.08em] text-[#666B75]">
                    <th className="py-3.5 pr-4 font-semibold">Capability</th>
                    <th className="py-3.5 px-4 text-[#0D0F12] font-bold">mlopsde.me</th>
                    <th className="py-3.5 px-4 font-normal">AWS SAGEMAKER EDGE</th>
                    <th className="py-3.5 px-4 font-normal">EDGE IMPULSE</th>
                    <th className="py-3.5 px-4 font-normal">WEIGHTS &amp; BIASES</th>
                  </tr>
                </thead>
                <tbody className="text-[14px] divide-y divide-[#ECE6E4]">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.capability} className="hover:bg-[#F7F7F9] transition-colors">
                      <td className="py-4 pr-4 font-semibold text-[#0D0F12]">{row.capability}</td>
                      <td className="py-4 px-4 font-semibold text-[#0D0F12]">{row.mlops}</td>
                      <td className="py-4 px-4 text-[#666B75]">{row.aws}</td>
                      <td className="py-4 px-4 text-[#666B75]">{row.ei}</td>
                      <td className="py-4 px-4 text-[#666B75]">{row.wb}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Full-Bleed Dark Editorial Band (Carbon Night #0A0D12 + Ignition Vermilion #FD562A) */}
      <section className="relative bg-[#0A0D12] text-[#F2F4F8] h-[540px] sm:h-[600px] w-full overflow-hidden flex items-center">
        <img
          src="/lab-bench-real.webp"
          alt=""
          aria-hidden="true"
          width="1200"
          height="800"
          loading="lazy"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-45"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(10,13,18,0.94) 0%, rgba(10,13,18,0.72) 54%, rgba(10,13,18,0.32) 100%)',
          }}
        />
        <div className="relative z-10 max-w-[1320px] w-full mx-auto px-6 sm:px-8">
          <div className="max-w-[680px] border-l-[3px] border-[#FD562A] pl-8 space-y-6">
            <h2 className="font-display font-bold text-[clamp(2.2rem,4.3vw,3.8rem)] leading-[1.08] tracking-[-0.028em] text-[#FD562A]">
              Built to deploy.
              <br />
              Built to recover.
            </h2>
            <p className="text-[17px] sm:text-[19px] font-light leading-[1.52] text-[#F2F4F8]/92 max-w-[560px]">
              One static Apache 2.0 Go agent, zero cloud lock-in, and verified ARM64 releases —
              self-host inside your factory LAN or run on our portable control plane.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-4">
              <a href="/dashboard" className="cta-brand">
                Start Free (10 Devices)
              </a>
              <a href="/benchmarks" className="cta-outline-dark">
                View Benchmarks
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
