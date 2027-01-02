import React from 'react';
import { Cpu, Database, ShieldCheck, Wrench } from 'lucide-react';

const PILLARS = [
  {
    id: 'pillar-1',
    number: '01',
    icon: Wrench,
    title: 'Self-Healing Hardware & Fleet Intelligence',
    summary: 'Built for factory NAT firewalls, battery-powered robots, and physically isolated air-gapped sites.',
    items: [
      {
        name: 'LAN Swarm Mesh & Leader Election',
        status: 'Agent Live',
        detail: 'Deterministic lowest-ID leader pulls once over WAN; peers fetch SHA-256-verified blobs over HTTP/UDP LAN.',
      },
      {
        name: 'Thermal, Battery & CPU Governor',
        status: 'Agent Live',
        detail: 'Reads Linux sysfs thermal & power_supply; defers swaps above 70°C, below 25% discharging, or ≥85% CPU.',
      },
      {
        name: 'Outbound-Only Rescue Console',
        status: 'Agent + API Live',
        detail: 'Default-OFF HTTPS/:443 poll relay (/v1/rescue/*), readonly allowlist, 15m TTL, SHA-256 hash-chained log.',
      },
      {
        name: 'USB .mlops Sneakernet Sync',
        status: 'Agent Live',
        detail: 'Idempotent --usb-sync applies Ed25519-signed bundles offline and fsync-writes audit receipts back to USB.',
      },
    ],
  },
  {
    id: 'pillar-2',
    number: '02',
    icon: Database,
    title: 'Autonomous Edge Data & Self-Improving AI',
    summary: 'Capture failures without streaming terabytes of video, validate safely in shadow mode, and replay in 3D.',
    items: [
      {
        name: 'Black-Box Edge Flight Recorder',
        status: 'Agent Live',
        detail: 'Bounded ~2 MiB RAM 10s ring buffer freezes [-5s, +5s] clips on conf < 0.65, disconnect, or rollback.',
      },
      {
        name: 'Silent Shadow-Mode Cohorts',
        status: 'Agent Live',
        detail: 'Deterministic SHA-256 rollout buckets compare Slot B against Slot A latency & confidence before promotion.',
      },
      {
        name: 'Encrypted Federated LoRA Deltas',
        status: 'Agent + API Live',
        detail: 'Local threshold calibration + MLOPSENC1 AES-256-GCM weight deltas registered via /v1/federated/deltas.',
      },
      {
        name: 'Time-Travel Incident Replay',
        status: 'Agent + API Live',
        detail: 'Persists model digest, driver ABI, and clip SHA linked straight to MuJoCo Live (/v1/replays, --list-replays).',
      },
    ],
  },
  {
    id: 'pillar-3',
    number: '03',
    icon: Cpu,
    title: 'Multi-Silicon Compiler & Edge FinOps',
    summary: 'Honest real-toolchain compilation, real binary deltas, and per-SIM monthly cellular budgets.',
    items: [
      {
        name: '5-Target Compiler & Delta Matrix',
        status: 'ONNX Live · NPU SDK Req.',
        detail: 'scripts/compiler_matrix.py runs real QInt8 ONNX + BSDIFF40 deltas; probes trtexec/hailo/rknn/ovc honestly.',
      },
      {
        name: 'Monthly Cellular Data Caps',
        status: 'Agent Live',
        detail: 'MLOPS_CELLULAR_CAP_MB throttles bulk uploads on metered 4G while critical safety heartbeats always bypass.',
      },
      {
        name: 'HIL Release Gate Runner',
        status: 'Runner Live · Rack Req.',
        detail: 'scripts/hil_runner.py measures real host thermals, p50/p95 ms & cosine similarity against strict pass/fail gates.',
      },
    ],
  },
  {
    id: 'pillar-4',
    number: '04',
    icon: ShieldCheck,
    title: 'Zero-Trust Identity & Compliance',
    summary: 'Protect proprietary weights on deployed SD cards and prove fleet posture to enterprise auditors.',
    items: [
      {
        name: 'TPM 2.0 Quote & PCR Adapter',
        status: 'Hardware Req.',
        detail: 'Probes /dev/tpmrm0 & ATECC608; runs real tpm2_pcrread / tpm2_unseal and fails closed when absent.',
      },
      {
        name: 'Volatile RAM (tmpfs) Model Vault',
        status: 'Agent Live',
        detail: 'Decrypts MLOPSENC1 strictly into /dev/shm (0400), zeroes RAM buffers, and scrubs plaintext on close.',
      },
      {
        name: 'Signed Posture & Evidence APIs',
        status: 'Agent + API Live',
        detail: '--compliance-report & GET /v1/compliance/posture report real signing, attestation & audit-chain state.',
      },
    ],
  },
];

export function EnterprisePillarsBand() {
  return (
    <section
      id="pillars"
      aria-label="Four-pillar platform capabilities"
      className="bg-[#F6F7F9] text-[#0D0F12] py-20 md:py-28 border-t border-[#E2E6EC]"
    >
      <div className="max-w-[1320px] mx-auto px-6 sm:px-8 space-y-16">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-[680px]">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#B83210] font-semibold">
              6 Core + 4 Enterprise Pillars · 12 Capabilities · Apache 2.0
            </div>
            <h2 className="font-display font-bold text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.08] tracking-[-0.028em] text-[#0D0F12]">
              Built beyond basic OTA for <span className="brand-pill">physical AI.</span>
            </h2>
          </div>
          <p className="text-[15.5px] leading-[1.6] text-[#475060] max-w-[440px]">
            Every capability ships honestly labeled — live in the Go daemon and REST API today, or
            explicitly flagged where licensed vendor SDKs or physical rack hardware are required.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {PILLARS.map((p) => {
            const Icon = p.icon;
            return (
              <article
                key={p.id}
                data-gsap-reveal
                className="bg-white border border-[#E2E6EC] rounded-[16px] p-8 flex flex-col gap-6 transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-[12px] bg-[#0F141E] text-[#FD562A] flex items-center justify-center shrink-0">
                      <Icon size={22} strokeWidth={1.8} />
                    </div>
                    <div>
                      <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#646E7E] font-semibold">
                        Pillar {p.number}
                      </div>
                      <h3 className="font-display font-bold text-[21px] leading-tight tracking-[-0.02em] text-[#0D0F12] mt-1">
                        {p.title}
                      </h3>
                    </div>
                  </div>
                </div>

                <p className="text-[14.5px] leading-[1.6] text-[#475060]">
                  {p.summary}
                </p>

                <ul className="space-y-4 pt-4 border-t border-[#E2E6EC]">
                  {p.items.map((item) => {
                    const isHw = item.status.includes('Req.');
                    return (
                      <li key={item.name} className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-display font-bold text-[15px] text-[#0D0F12]">
                            {item.name}
                          </span>
                          <span
                            className={`font-mono-tech text-[10.5px] uppercase tracking-[0.06em] font-semibold px-2.5 py-1 rounded-full ${
                              isHw
                                ? 'bg-[#F6F7F9] text-[#475060] border border-[#CBD5E1]'
                                : 'bg-[#D93D16]/10 text-[#B83210] border border-[#D93D16]/25'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <p className="text-[13.5px] leading-[1.55] text-[#646E7E]">
                          {item.detail}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

