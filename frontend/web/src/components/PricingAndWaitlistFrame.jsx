import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, FileCode2, GitBranch, Lock, ShieldCheck } from 'lucide-react';
import { joinWaitlist } from '../lib/api';

const PRICING_TIERS = [
  {
    name: 'Starter Free',
    price: '$0',
    period: 'forever',
    devices: 'Up to 10 devices',
    highlight: false,
    features: [
      'Apache 2.0 <8 MB Go edge daemon',
      'Ed25519 manifest & SHA-256 checks',
      'ONNX, TensorRT, RKNN & Hailo compile',
      'Local SQLite WAL & 294ms rollback',
    ],
    cta: 'Install Free Agent',
    href: '/dashboard.html',
  },
  {
    name: 'Starter Pro',
    price: '$49',
    period: '/month',
    devices: 'Up to 25 devices',
    highlight: false,
    features: [
      'Everything in Free + 25 edge nodes',
      'bsdiff4 binary delta & LoRA OTA',
      'Thermal & batch=1 OOM protection',
      '500 MB Wi-Fi active learning queue',
    ],
    cta: 'Upgrade to Pro',
    href: '/dashboard.html?upgrade=starter_pro',
  },
  {
    name: 'Growth Fleet',
    price: '$99',
    period: '/month',
    devices: 'Up to 50 devices',
    highlight: true,
    badge: 'MOST POPULAR',
    features: [
      'Everything in Pro + 50 edge nodes',
      'Control-plane Read-Only SQL Copilot',
      'S3 + Hugging Face dataset export',
      'Canary staged rollout health gates',
    ],
    cta: 'Start Growth Trial',
    href: '/dashboard.html?upgrade=growth',
  },
  {
    name: 'Fleet Scale',
    price: '$499',
    period: '/month',
    devices: 'Up to 500 devices',
    highlight: false,
    features: [
      'Up to 500 heterogeneous edge nodes',
      'Self-hosted Docker / Air-gap option',
      'Multi-tenant RBAC & Slack/PagerDuty',
      'Priority silicon kernel support',
    ],
    cta: 'Deploy Fleet Control',
    href: '/dashboard.html?upgrade=team',
  },
];

const USAGE_ADDONS = [
  { title: 'Delta Patch CDN Egress', rate: '$0.08 / GB', note: 'Only differential bytes billed' },
  { title: '1-Year Immutable Audit Trail', rate: '$39 / month', note: 'SLSA L3 + incident history' },
  { title: 'Fleet Watchdog Expansion', rate: '$1.50 / node / mo', note: 'Pay-as-you-grow overage' },
];

export function PricingAndWaitlistFrame({ preview, standalone = false }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [vertical, setVertical] = useState('industrial-vision');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [waitlistCount, setWaitlistCount] = useState(preview?.waitlist_count ?? null);

  React.useEffect(() => {
    if (preview?.waitlist_count !== undefined) {
      setWaitlistCount(preview.waitlist_count);
    }
  }, [preview?.waitlist_count]);

  const handleWaitlistSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const resp = await joinWaitlist({ email: email.trim(), name: name.trim(), source: vertical });
      const pos = resp?.data?.position;
      setStatusMsg(
        pos
          ? `Registered at queue position #${pos}. Confirmation dispatched from mlopsde.me.`
          : 'Registered for priority onboarding.'
      );
      if (typeof pos === 'number') setWaitlistCount(pos);
      setEmail('');
      setName('');
    } catch (err) {
      setErrorMsg(err.message || 'Could not register waitlist request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="pricing" className={`${standalone ? 'pt-28' : 'py-10'} pb-20 px-4 md:px-8 space-y-10`}>
      <div className="max-w-[1260px] mx-auto space-y-10">
        {/* Pricing Frame */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.55 }}
          className="atelier-frame p-6 sm:p-8 md:p-12"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[rgba(17,18,20,0.08)]">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <span className="font-mono-tech text-xs font-semibold text-[#FF5A1F]">
                  [ 06 / 06 ]
                </span>
                <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#828690]">
                  Transparent Pricing Ladder &middot; No $0 -&gt; $499 Cliff
                </span>
              </div>
              <h2 className="font-display font-bold text-[clamp(1.85rem,3.4vw,2.75rem)] leading-[1.08] text-[#111214]">
                Scale from 10 pilot boards to 500 nodes{' '}
                <span className="font-serif-accent text-[clamp(2rem,3.6vw,3rem)]">smoothly</span>.
              </h2>
            </div>
            <p className="text-sm text-[#4D515A] max-w-[340px]">
              14-day free trial on Pro &amp; Growth. Self-hostable control plane for air-gapped
              factories.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.name}
                className={`rounded-2xl p-6 flex flex-col justify-between transition-all border ${
                  tier.highlight
                    ? 'bg-[#111214] text-white border-[#111214] shadow-xl'
                    : 'bg-[#FAF9F6] text-[#111214] border-[rgba(17,18,20,0.09)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-base">{tier.name}</span>
                    {tier.badge && (
                      <span className="px-2 py-0.5 rounded-full bg-[#FF5A1F] text-white font-mono-tech text-[10px] font-bold">
                        {tier.badge}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="font-display font-bold text-4xl tracking-tight">
                      {tier.price}
                    </span>
                    <span
                      className={`font-mono-tech text-xs ${
                        tier.highlight ? 'text-white/60' : 'text-[#828690]'
                      }`}
                    >
                      {tier.period}
                    </span>
                  </div>

                  <div
                    className={`mt-1.5 font-mono-tech text-xs font-semibold ${
                      tier.highlight ? 'text-[#FF5A1F]' : 'text-[#FF5A1F]'
                    }`}
                  >
                    {tier.devices}
                  </div>

                  <ul className="mt-5 space-y-2.5 text-xs leading-relaxed">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <Check
                          size={14}
                          className={
                            tier.highlight
                              ? 'text-[#4ADE80] shrink-0 mt-0.5'
                              : 'text-[#135D33] shrink-0 mt-0.5'
                          }
                        />
                        <span className={tier.highlight ? 'text-white/85' : 'text-[#4D515A]'}>
                          {f}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href={tier.href}
                  className={`mt-7 w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full font-display font-semibold text-xs transition-colors ${
                    tier.highlight
                      ? 'bg-[#FF5A1F] hover:bg-[#EB4C12] text-white'
                      : 'bg-white border border-[rgba(17,18,20,0.14)] text-[#111214] hover:bg-[#EAE8E1]'
                  }`}
                >
                  {tier.cta} <ArrowRight size={13} />
                </a>
              </div>
            ))}
          </div>

          {/* Usage Add-ons Bar */}
          <div className="mt-8 rounded-2xl bg-[#F5F4F0] border border-[rgba(17,18,20,0.08)] p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#FF5A1F]">
                  USAGE ADD-ON OPTIONS
                </div>
                <div className="text-xs text-[#4D515A] mt-0.5">
                  Metered storage and delta transfer without forcing premature enterprise contracts.
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 max-w-[740px]">
                {USAGE_ADDONS.map((addon) => (
                  <div
                    key={addon.title}
                    className="rounded-xl bg-white border border-[rgba(17,18,20,0.08)] px-3.5 py-2.5"
                  >
                    <div className="font-mono-tech text-xs font-bold text-[#111214]">
                      {addon.rate}
                    </div>
                    <div className="text-xs font-medium text-[#111214]">{addon.title}</div>
                    <div className="text-[11px] text-[#828690]">{addon.note}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Open Source Trust + Live Waitlist Band */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Open Source Trust */}
          <div className="lg:col-span-6 atelier-frame p-7 space-y-5">
            <div className="flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
              <ShieldCheck size={15} className="text-[#135D33]" />
              RADICAL OPEN-SOURCE TRANSPARENCY
            </div>
            <h3 className="font-display font-bold text-2xl text-[#111214]">
              Inspect every byte before running <code className="font-mono-tech text-lg">curl | sh</code>.
            </h3>
            <p className="text-sm text-[#4D515A] leading-relaxed">
              Our &lt;8 MB Go daemon, <code className="font-mono-tech text-xs">bsdiff4</code>{' '}
              patcher, and multi-silicon hardware probes are open source under Apache 2.0 with
              SHA-256 verified installs and public CI test suites.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <a
                href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev"
                target="_blank"
                rel="noreferrer"
                className="atelier-subcard p-3.5 hover:border-[#111214] transition-colors"
              >
                <GitBranch size={15} className="text-[#FF5A1F] mb-2" />
                <div className="font-display font-bold text-xs text-[#111214]">GitHub Repo</div>
                <div className="font-mono-tech text-[11px] text-[#828690]">Apache 2.0 Go</div>
              </a>
              <a
                href="/install.sh"
                className="atelier-subcard p-3.5 hover:border-[#111214] transition-colors"
              >
                <FileCode2 size={15} className="text-[#FF5A1F] mb-2" />
                <div className="font-display font-bold text-xs text-[#111214]">install.sh</div>
                <div className="font-mono-tech text-[11px] text-[#828690]">--dry-run flag</div>
              </a>
              <a
                href="/incidents.html"
                className="atelier-subcard p-3.5 hover:border-[#111214] transition-colors"
              >
                <Lock size={15} className="text-[#FF5A1F] mb-2" />
                <div className="font-display font-bold text-xs text-[#111214]">Post-Mortems</div>
                <div className="font-mono-tech text-[11px] text-[#828690]">Ed25519 Logs</div>
              </a>
            </div>
          </div>

          {/* Live Onboarding / Waitlist Form */}
          <div className="lg:col-span-6 atelier-frame p-7 flex flex-col justify-between space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono-tech text-xs font-semibold text-[#FF5A1F]">
                DIRECT ENGINEERING ONBOARDING
              </div>
              {waitlistCount !== null && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#EAE8E1] font-mono-tech text-[11px] text-[#111214]">
                  Queue #{waitlistCount} teams
                </span>
              )}
            </div>

            <form onSubmit={handleWaitlistSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Engineer / Company name"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] border border-[rgba(17,18,20,0.12)] text-sm text-[#111214] focus:outline-none focus:border-[#111214]"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="work@company.com"
                  className="px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] border border-[rgba(17,18,20,0.12)] text-sm text-[#111214] focus:outline-none focus:border-[#111214]"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  value={vertical}
                  onChange={(e) => setVertical(e.target.value)}
                  aria-label="Primary deployment vertical"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] border border-[rgba(17,18,20,0.12)] text-sm text-[#111214] focus:outline-none focus:border-[#111214]"
                >
                  <option value="industrial-vision">
                    Industrial Vision &amp; Factory Automation
                  </option>
                  <option value="drones-robotics">
                    Autonomous Drones &amp; Agri/Field Robotics
                  </option>
                </select>
                <button
                  type="submit"
                  disabled={submitting}
                  className="cta-primary justify-center !py-2.5"
                >
                  {submitting ? 'Submitting...' : 'Request Onboarding >>'}
                </button>
              </div>
            </form>

            {statusMsg && (
              <div className="p-3 rounded-xl bg-[#DFF3E4] text-[#135D33] font-mono-tech text-xs">
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-mono-tech text-xs">
                {errorMsg}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
