import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, FileCode2, GitBranch, Lock, ShieldCheck } from 'lucide-react';
import { joinWaitlist } from '../lib/api';

const PRICING_TIERS = [
  {
    key: 'starter',
    name: 'Starter Free',
    price: '$0',
    period: 'forever',
    devices: 'Up to 10 devices',
    highlight: false,
    features: [
      'Apache 2.0 ~10.5 MB Go edge daemon',
      'Ed25519 manifest & SHA-256 checks',
      'ONNX, TensorRT, RKNN & Hailo compile',
      'Local SQLite WAL & 294ms rollback',
    ],
    cta: 'Install Free Agent',
    href: '/dashboard',
  },
  {
    key: 'starter_pro',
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
    href: '/dashboard?upgrade=starter_pro',
  },
  {
    key: 'growth',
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
    href: '/dashboard?upgrade=growth',
  },
  {
    key: 'team',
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
    href: '/dashboard?upgrade=team',
  },
];

const USAGE_ADDONS = [
  { title: 'Delta Patch CDN Egress', rate: '$0.08 / GB', note: 'Only differential bytes billed' },
  { title: '1-Year Immutable Audit Trail', rate: '$39 / month', note: 'SLSA L3 + incident history' },
  { title: 'Fleet Watchdog Expansion', rate: '$1.50 / node / mo', note: 'Pay-as-you-grow overage' },
];

export function PricingAndWaitlistFrame({ preview, standalone = false, sessionUser = null }) {
  const [email, setEmail] = useState(sessionUser?.email || '');
  const [name, setName] = useState(sessionUser?.name || '');
  const [vertical, setVertical] = useState('industrial-vision');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [waitlistCount, setWaitlistCount] = useState(preview?.waitlist_count ?? null);

  React.useEffect(() => {
    if (sessionUser?.email && !email) setEmail(sessionUser.email);
    if (sessionUser?.name && !name) setName(sessionUser.name);
  }, [sessionUser]);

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
    <>
      <section id="pricing" className={`band-white ${standalone ? 'pt-28 pb-16' : 'py-14 md:py-20'}`}>
        <div className="max-w-[1340px] mx-auto px-5 md:px-10 space-y-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.5 }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-black/8"
          >
            <div>
              <div className="kicker-index mb-3">
                08 — Fleet Licensing
              </div>
              {standalone ? (
                <h1 className="hero-h font-display font-semibold text-[clamp(1.95rem,3vw,2.55rem)] leading-[1.08] tracking-[-0.018em] text-[#111214]">
                  Scale from 10 pilot boards to 500 production nodes.
                </h1>
              ) : (
                <h2 className="font-display font-semibold text-[clamp(1.7rem,2.7vw,2.28rem)] leading-[1.1] tracking-[-0.018em] text-[#111214]">
                  Scale from 10 pilot boards to 500 production nodes.
                </h2>
              )}
            </div>
            <p className="text-sm text-[#4D515A] max-w-[340px]">
              14-day free trial on Pro &amp; Growth. Self-hostable control plane for air-gapped
              factories.
            </p>
          </motion.div>

          <div className="refero-frame">
            <div className="refero-grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
              {PRICING_TIERS.map((tier, tierIdx) => {
                const activeTierNorm = String(sessionUser?.tier || '').toLowerCase();
                const isCurrent =
                  Boolean(sessionUser) &&
                  (activeTierNorm === tier.key ||
                    (tier.key === 'starter' && (activeTierNorm === 'free' || activeTierNorm === '')));
                return (
                <div
                  key={tier.name}
                  className={`p-6 flex flex-col justify-between transition-colors ${
                    isCurrent
                      ? 'bg-white border-t-2 border-t-[#135D33]'
                      : tier.highlight
                      ? 'bg-white border-t-2 border-t-[#FF5A1F]'
                      : 'refero-cell-bone'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-black/8 min-h-[34px]">
                      <span className="refero-index text-[#FF5A1F]">[0{tierIdx + 1}]</span>
                      {isCurrent ? (
                        <span className="px-2 py-0.5 bg-[#EAF6EE] border border-[#135D33]/25 text-[#135D33] font-mono-tech text-[10px] font-bold">
                          Current Plan
                        </span>
                      ) : tier.badge ? (
                        <span className="px-2 py-0.5 bg-[#FDF2EE] border border-[#FF5A1F]/25 text-[#FF5A1F] font-mono-tech text-[10px] font-semibold">
                          Most Popular
                        </span>
                      ) : (
                        <span className="refero-index">{tier.key.toUpperCase()}</span>
                      )}
                    </div>

                    <div className="font-display font-bold text-base text-[#111214]">
                      {tier.name}
                    </div>

                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="font-display font-bold text-4xl tracking-tight text-[#111214]">
                        {tier.price}
                      </span>
                      <span className="font-mono-tech text-xs text-[#7C808B]">
                        {tier.period}
                      </span>
                    </div>

                    <div className="mt-1.5 font-mono-tech text-xs font-semibold text-[#FF5A1F]">
                      {tier.devices}
                    </div>

                    <ul className="mt-5 space-y-2.5 text-xs leading-relaxed">
                      {tier.features.map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <Check
                            size={14}
                            className="text-[#135D33] shrink-0 mt-0.5"
                          />
                          <span className="text-[#4D515A]">
                            {f}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href={isCurrent ? '/dashboard?tab=settings' : tier.href}
                    className={`mt-7 w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 font-display font-semibold text-xs transition-colors ${
                      isCurrent
                        ? 'bg-[#135D33] hover:bg-[#0F4928] text-white'
                        : tier.highlight
                        ? 'bg-[#111214] hover:bg-[#FF5A1F] text-white'
                        : 'bg-white border border-black/14 text-[#111214] hover:bg-[#EAE8E3]'
                    }`}
                  >
                    {isCurrent ? 'Open Plan & Usage' : tier.cta} <ArrowRight size={13} />
                  </a>
                </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-[#FAF9F6] border border-black/10 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#FF5A1F]">
                USAGE ADD-ON OPTIONS
              </div>
              <div className="text-xs text-[#4D515A] mt-0.5">
                Metered storage &amp; delta bandwidth without forcing premature enterprise contracts.
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 max-w-[760px]">
              {USAGE_ADDONS.map((addon) => (
                <div key={addon.title} className="rounded-xl bg-white border border-black/8 px-4 py-3">
                  <div className="font-mono-tech text-xs font-bold text-[#111214]">{addon.rate}</div>
                  <div className="text-xs font-medium text-[#111214]">{addon.title}</div>
                  <div className="text-[11px] text-[#7C808B]">{addon.note}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="waitlist" className="band-stone py-14 md:py-20">
        <span id="wl" />
        <div className="max-w-[1340px] mx-auto px-5 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6 space-y-5">
            <div className="flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#111214]">
              <ShieldCheck size={15} className="text-[#135D33]" />
              APACHE 2.0 AUDITABILITY
            </div>
            <h3 className="font-display font-bold text-2xl md:text-3xl text-[#111214]">
              Inspect every byte before running{' '}
              <code className="font-mono-tech text-xl bg-white px-2 py-0.5 rounded">curl | sh</code>.
            </h3>
            <p className="text-sm text-[#4D515A] leading-relaxed max-w-[520px]">
              Our ~4.5 MB compressed static Go daemon (<code className="font-mono-tech text-xs">mlopsd</code>), <code className="font-mono-tech text-xs">bsdiff4</code> patcher,
              and hardware probes are open source under Apache 2.0 with SHA-256 verified installs.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <a
                href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev"
                target="_blank"
                rel="noreferrer"
                className="rounded-2xl bg-white p-4 hover:bg-[#F9F8F6] transition-colors"
              >
                <GitBranch size={15} className="text-[#FF5A1F] mb-2" />
                <div className="font-display font-bold text-xs text-[#111214]">GitHub Repo</div>
                <div className="font-mono-tech text-[11px] text-[#7C808B]">Apache 2.0 Go</div>
              </a>
              <a
                href="/install.sh"
                className="rounded-2xl bg-white p-4 hover:bg-[#F9F8F6] transition-colors"
              >
                <FileCode2 size={15} className="text-[#FF5A1F] mb-2" />
                <div className="font-display font-bold text-xs text-[#111214]">install.sh</div>
                <div className="font-mono-tech text-[11px] text-[#7C808B]">--dry-run flag</div>
              </a>
              <a
                href="/incidents.html"
                className="rounded-2xl bg-white p-4 hover:bg-[#F9F8F6] transition-colors"
              >
                <Lock size={15} className="text-[#FF5A1F] mb-2" />
                <div className="font-display font-bold text-xs text-[#111214]">Post-Mortems</div>
                <div className="font-mono-tech text-[11px] text-[#7C808B]">Ed25519 Logs</div>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-3xl bg-white p-7 md:p-9 flex flex-col justify-between space-y-5 border border-black/8">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-mono-tech text-xs font-semibold text-[#FF5A1F]">
                CUSTOM SILICON &amp; AIR-GAPPED PILOT
              </div>
              <a
                href={sessionUser ? '/dashboard?tab=settings' : '/login'}
                className="px-2.5 py-1 rounded-full bg-[#F4F3EE] hover:bg-[#EAE8E3] font-mono-tech text-[11px] font-semibold text-[#111214] transition-colors"
              >
                {sessionUser ? 'Manage Keys & Plan →' : 'Self-Serve 10 Nodes Free →'}
              </a>
            </div>

            <form onSubmit={handleWaitlistSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Engineer / Company name"
                  className="px-3.5 py-2.5 rounded-xl bg-[#F4F3EE] text-sm text-[#111214] focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="work@company.com"
                  className="px-3.5 py-2.5 rounded-xl bg-[#F4F3EE] text-sm text-[#111214] focus:outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  value={vertical}
                  onChange={(e) => setVertical(e.target.value)}
                  aria-label="Primary deployment vertical"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F4F3EE] text-sm text-[#111214] focus:outline-none"
                >
                  <option value="industrial-vision">
                    Industrial Vision &amp; Factory Automation
                  </option>
                  <option value="drones-robotics">
                    Autonomous Drones &amp; Agri/Field Robotics
                  </option>
                  <option value="clinical-imaging">
                    Clinical Imaging &amp; Diagnostics
                  </option>
                  <option value="retail-pos">
                    Retail Checkout &amp; Shelf Vision
                  </option>
                </select>
                <button
                  type="submit"
                  disabled={submitting}
                  className="cta-primary justify-center !py-2.5"
                >
                  {submitting ? 'Submitting...' : 'Request Pilot Setup'}
                </button>
              </div>
            </form>

            {statusMsg && (
              <div className="p-3 rounded-xl bg-[#DFF3E4] text-[#135D33] font-mono-tech text-xs">
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 text-red-700 font-mono-tech text-xs">
                {errorMsg}
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
