import React, { useState } from 'react';
import { ArrowRight, Check, FileCode2, GitBranch, Lock, ShieldCheck } from 'lucide-react';
import { joinWaitlist } from '../lib/api';
import { PRODUCT_CONFIG } from '../lib/productConfig';
import { ErrorBanner, LoadingSpinner, translateApiError, useToast, validateEmail } from './uiFeedback';

const PRICING_TIERS = PRODUCT_CONFIG.pricingTiers;
const USAGE_ADDONS = PRODUCT_CONFIG.usageAddons;
const INR_PRICE_MAP = {
  starter: '₹0',
  starter_pro: '₹3,999',
  growth: '₹7,999',
  team: '₹41,999',
};

export function PricingAndWaitlistFrame({ preview, standalone = false, sessionUser = null }) {
  const [currency, setCurrency] = useState('USD');
  const [email, setEmail] = useState(sessionUser?.email || '');
  const [name, setName] = useState(sessionUser?.name || '');
  const [vertical, setVertical] = useState('industrial-vision');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorObj, setErrorObj] = useState(null);
  const [emailErr, setEmailErr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [waitlistCount, setWaitlistCount] = useState(preview?.waitlist_count ?? null);
  const { pushToast } = useToast();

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
    if (submitting) return;
    const vErr = validateEmail(email);
    setEmailErr(vErr);
    if (vErr) return;
    setSubmitting(true);
    setErrorObj(null);
    setStatusMsg('');
    try {
      const resp = await joinWaitlist({ email: email.trim(), name: name.trim(), source: vertical });
      const pos = resp?.data?.position;
      const msg = pos
        ? `Registered at queue position #${pos}. Confirmation dispatched from mlopsde.me.`
        : 'Registered for priority onboarding.';
      setStatusMsg(msg);
      pushToast(msg, 'ok');
      if (typeof pos === 'number') setWaitlistCount(pos);
      setEmail('');
      setName('');
    } catch (err) {
      setErrorObj(translateApiError(err, 'Could not register waitlist request.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section id="pricing" className={`band-white ${standalone ? 'pt-28 pb-16' : 'py-14 md:py-20'}`}>
        <div className="max-w-[1340px] mx-auto px-5 md:px-10 space-y-8">
          <div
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
            <div className="flex flex-col sm:items-end gap-3">
              <p className="text-sm text-[#4D515A] max-w-[340px] sm:text-right">
                14-day free trial on Pro &amp; Growth. Self-hostable control plane for air-gapped
                factories.
              </p>
              <div
                role="group"
                aria-label="Billing currency"
                className="inline-flex rounded-full bg-[#F4F3EE] border border-black/10 p-0.5 font-mono-tech text-[11px] w-fit"
              >
                {['USD', 'INR'].map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    aria-pressed={currency === cur}
                    onClick={() => setCurrency(cur)}
                    className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                      currency === cur
                        ? 'bg-[#111214] text-white font-semibold'
                        : 'text-[#4D515A] hover:text-[#111214]'
                    }`}
                  >
                    {cur === 'USD' ? 'USD ($)' : 'INR (₹)'}
                  </button>
                ))}
              </div>
            </div>
          </div>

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
                      <span className="refero-index text-[#B9380D]">[0{tierIdx + 1}]</span>
                      {isCurrent ? (
                        <span className="px-2 py-0.5 bg-[#EAF6EE] border border-[#135D33]/25 text-[#135D33] font-mono-tech text-[10px] font-bold">
                          Current Plan
                        </span>
                      ) : tier.badge ? (
                        <span className="px-2 py-0.5 bg-[#FDF2EE] border border-[#FF5A1F]/25 text-[#B9380D] font-mono-tech text-[10px] font-semibold">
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
                      <span className="font-display font-bold text-4xl tracking-tight text-[#111214] tabular-nums">
                        {currency === 'INR' ? (INR_PRICE_MAP[tier.key] || tier.price) : tier.price}
                      </span>
                      <span className="font-mono-tech text-xs text-[#565A63]">
                        {tier.period}
                      </span>
                    </div>

                    <div className="mt-1.5 font-mono-tech text-xs font-semibold text-[#B9380D]">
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
              <div className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#B9380D]">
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
                  <div className="text-[11px] text-[#565A63]">{addon.note}</div>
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
            <h2 className="font-display font-bold text-2xl md:text-3xl text-[#111214]">
              Inspect every byte before running{' '}
              <code className="font-mono-tech text-xl bg-white px-2 py-0.5 rounded">curl | sh</code>.
            </h2>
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
                <div className="font-mono-tech text-[11px] text-[#565A63]">Apache 2.0 Go</div>
              </a>
              <a
                href="/install.sh"
                className="rounded-2xl bg-white p-4 hover:bg-[#F9F8F6] transition-colors"
              >
                <FileCode2 size={15} className="text-[#FF5A1F] mb-2" />
                <div className="font-display font-bold text-xs text-[#111214]">install.sh</div>
                <div className="font-mono-tech text-[11px] text-[#565A63]">--dry-run flag</div>
              </a>
              <a
                href="/incidents"
                className="rounded-2xl bg-white p-4 hover:bg-[#F9F8F6] transition-colors"
              >
                <Lock size={15} className="text-[#FF5A1F] mb-2" />
                <div className="font-display font-bold text-xs text-[#111214]">Post-Mortems</div>
                <div className="font-mono-tech text-[11px] text-[#565A63]">Ed25519 Logs</div>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-3xl bg-white p-7 md:p-9 flex flex-col justify-between space-y-5 border border-black/8">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-mono-tech text-xs font-semibold text-[#B9380D]">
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
                  aria-label="Engineer or company name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Engineer / Company name"
                  className="px-3.5 py-2.5 rounded-xl bg-[#F4F3EE] text-sm text-[#111214] focus:outline-none"
                />
                <div>
                  <input
                    type="email"
                    aria-label="Work email address"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailErr) setEmailErr('');
                    }}
                    placeholder="work@company.com"
                    aria-invalid={Boolean(emailErr)}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F4F3EE] text-sm text-[#111214] focus:outline-none border ${
                      emailErr ? 'border-[#A8200D]' : 'border-transparent'
                    }`}
                  />
                  {emailErr && (
                    <div className="mt-1 text-[11px] text-[#A8200D]">{emailErr}</div>
                  )}
                </div>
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
                  className="cta-primary justify-center !py-2.5 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {submitting && <LoadingSpinner />}
                  {submitting ? 'Submitting...' : 'Request Pilot Setup'}
                </button>
              </div>
            </form>

            {statusMsg && (
              <div className="p-3 rounded-xl bg-[#DFF3E4] text-[#135D33] font-mono-tech text-xs">
                {statusMsg}
              </div>
            )}
            {errorObj && (
              <ErrorBanner error={errorObj} onDismiss={() => setErrorObj(null)} />
            )}
          </div>
        </div>
      </section>
    </>
  );
}
