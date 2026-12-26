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
const INR_ADDON_MAP = {
  'Delta Patch CDN Egress': '₹6.50 / GB',
  '1-Year Immutable Audit Trail': '₹3,299 / month',
  'Fleet Watchdog Expansion': '₹125 / node / mo',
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
      <section id="pricing" className={`band-white ${standalone ? 'pt-28 pb-20' : 'py-20 md:py-28'} border-b border-[rgba(17,18,20,0.09)]`}>
        <div className="max-w-[1320px] mx-auto px-5 md:px-10 space-y-10">
          <div
            className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[rgba(17,18,20,0.09)]"
          >
            <div>
              <div className="kicker-index mb-3">
                Fleet Licensing
              </div>
              {standalone ? (
                <h1 className="hero-h font-display font-medium text-[clamp(2.25rem,3.6vw,3.1rem)] leading-[1.04] tracking-[-0.032em] text-[#111214]">
                  Scale from 10 pilot boards to 500 production nodes.
                </h1>
              ) : (
                <h2 className="font-display font-medium text-[clamp(1.8rem,2.8vw,2.45rem)] leading-[1.06] tracking-[-0.03em] text-[#111214]">
                  Scale from 10 pilot boards to 500 production nodes.
                </h2>
              )}
            </div>
            <div className="flex flex-col sm:items-end gap-3">
              <p className="text-[14.5px] text-[#4D515A] max-w-[340px] sm:text-right">
                14-day free trial on Pro &amp; Growth. Self-hostable control plane for air-gapped
                factories.
              </p>
              <div
                role="group"
                aria-label="Billing currency"
                className="inline-flex rounded-[6px] bg-[#F5F4F0] border border-[rgba(17,18,20,0.09)] p-0.5 font-mono-tech text-[11px] w-fit"
              >
                {['USD', 'INR'].map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    aria-pressed={currency === cur}
                    onClick={() => setCurrency(cur)}
                    className={`seg-inline px-3 h-8 rounded-[5px] cursor-pointer transition-colors ${
                      currency === cur
                        ? 'bg-[#111214] text-white font-medium'
                        : 'text-[#4D515A] hover:text-[#111214]'
                    }`}
                  >
                    {cur === 'USD' ? 'USD ($)' : 'INR (₹)'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {PRICING_TIERS.map((tier) => {
              const activeTierNorm = String(sessionUser?.tier || '').toLowerCase();
              const isCurrent =
                Boolean(sessionUser) &&
                (activeTierNorm === tier.key ||
                  (tier.key === 'starter' && (activeTierNorm === 'free' || activeTierNorm === '')));
              return (
              <div
                key={tier.name}
                className={`rounded-[8px] p-6 flex flex-col justify-between transition-colors ${
                  isCurrent
                    ? 'bg-white border border-[#135D33]'
                    : tier.highlight
                    ? 'bg-white border border-[#111214] shadow-[0_1px_2px_rgba(17,18,20,0.05),0_12px_28px_-20px_rgba(17,18,20,0.18)]'
                    : 'bg-[#FAF9F6] border border-[rgba(17,18,20,0.09)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4 min-h-[22px]">
                    <div className="font-display font-medium text-[16px] text-[#111214]">
                      {tier.name}
                    </div>
                    {isCurrent ? (
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#EAF6EE] border border-[#135D33]/25 text-[#135D33] font-mono-tech text-[10px] font-medium">
                        Current
                      </span>
                    ) : tier.badge ? (
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#111214] text-white font-mono-tech text-[10px] font-medium">
                        Popular
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <span className="font-display font-medium text-[42px] leading-none tracking-[-0.035em] text-[#111214] tabular-nums">
                      {currency === 'INR' ? (INR_PRICE_MAP[tier.key] || tier.price) : tier.price}
                    </span>
                    <span className="font-mono-tech text-xs text-[#565A63]">
                      {tier.period}
                    </span>
                  </div>

                  <div className="mt-2 font-mono-tech text-xs font-medium text-[#B9380D]">
                    {tier.devices}
                  </div>

                  <ul className="mt-6 pt-5 border-t border-[rgba(17,18,20,0.09)] space-y-2.5 text-[13px] leading-relaxed">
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
                  className={`mt-7 w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-[6px] font-medium text-[13.5px] transition-colors ${
                    isCurrent
                      ? 'bg-[#135D33] hover:bg-[#0F4928] text-white'
                      : tier.highlight
                      ? 'bg-[#111214] hover:bg-[#27292E] text-white'
                      : 'bg-white border border-[rgba(17,18,20,0.16)] text-[#111214] hover:border-[rgba(17,18,20,0.28)]'
                  }`}
                >
                  {isCurrent ? 'Open Plan & Usage' : tier.cta} <ArrowRight size={13} />
                </a>
              </div>
              );
            })}
          </div>

          <div className="rounded-[8px] bg-[#FAF9F6] border border-[rgba(17,18,20,0.09)] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.06em] text-[#B9380D]">
                USAGE ADD-ON OPTIONS
              </div>
              <div className="text-xs text-[#4D515A] mt-0.5">
                Metered storage &amp; delta bandwidth without forcing premature enterprise contracts.
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 max-w-[760px]">
              {USAGE_ADDONS.map((addon) => (
                <div key={addon.title} className="rounded-[6px] bg-white border border-[rgba(17,18,20,0.09)] px-4 py-3">
                  <div className="font-mono-tech text-xs font-medium text-[#111214] tabular-nums">
                    {currency === 'INR' ? (INR_ADDON_MAP[addon.title] || addon.rate) : addon.rate}
                  </div>
                  <div className="text-xs font-medium text-[#111214]">{addon.title}</div>
                  <div className="text-[11px] text-[#565A63]">{addon.note}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="waitlist" className="band-stone py-20 md:py-24">
        <span id="wl" />
        <div className="max-w-[1320px] mx-auto px-5 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6 space-y-5">
            <div className="flex items-center gap-2 font-mono-tech text-[11px] font-medium uppercase tracking-[0.06em] text-[#111214]">
              <ShieldCheck size={15} className="text-[#135D33]" />
              Apache 2.0 Auditability
            </div>
            <h2 className="font-display font-medium text-2xl md:text-3xl text-[#111214] tracking-[-0.028em]">
              Inspect every byte before running{' '}
              <code className="font-mono-tech text-xl bg-white border border-[rgba(17,18,20,0.09)] px-2 py-0.5 rounded-[5px]">curl | sh</code>.
            </h2>
            <p className="text-[14.5px] text-[#4D515A] leading-relaxed max-w-[520px]">
              Our ~4.5 MB compressed static Go daemon (<code className="font-mono-tech text-xs">mlopsd</code>), <code className="font-mono-tech text-xs">bsdiff4</code> patcher,
              and hardware probes are open source under Apache 2.0 with SHA-256 verified installs.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <a
                href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev"
                target="_blank"
                rel="noreferrer"
                className="rounded-[8px] bg-white border border-[rgba(17,18,20,0.09)] p-4 hover:border-[rgba(17,18,20,0.2)] transition-colors"
              >
                <GitBranch size={15} className="text-[#C2410C] mb-2" />
                <div className="font-display font-medium text-[13px] text-[#111214]">GitHub Repo</div>
                <div className="font-mono-tech text-[11px] text-[#565A63]">Apache 2.0 Go</div>
              </a>
              <a
                href="/install.sh"
                className="rounded-[8px] bg-white border border-[rgba(17,18,20,0.09)] p-4 hover:border-[rgba(17,18,20,0.2)] transition-colors"
              >
                <FileCode2 size={15} className="text-[#C2410C] mb-2" />
                <div className="font-display font-medium text-[13px] text-[#111214]">install.sh</div>
                <div className="font-mono-tech text-[11px] text-[#565A63]">--dry-run flag</div>
              </a>
              <a
                href="/incidents"
                className="rounded-[8px] bg-white border border-[rgba(17,18,20,0.09)] p-4 hover:border-[rgba(17,18,20,0.2)] transition-colors"
              >
                <Lock size={15} className="text-[#C2410C] mb-2" />
                <div className="font-display font-medium text-[13px] text-[#111214]">Post-Mortems</div>
                <div className="font-mono-tech text-[11px] text-[#565A63]">Ed25519 Logs</div>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-[8px] bg-white p-6 md:p-8 flex flex-col justify-between space-y-5 border border-[rgba(17,18,20,0.09)]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.06em] text-[#B9380D]">
                Custom Silicon &amp; Air-Gapped Pilot
              </div>
              <a
                href={sessionUser ? '/dashboard?tab=settings' : '/login'}
                className="px-2.5 py-1 rounded-[5px] bg-[#F5F4F0] hover:bg-[#EAE8E3] border border-[rgba(17,18,20,0.09)] font-mono-tech text-[11px] font-medium text-[#111214] transition-colors"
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
                  className="px-3.5 h-10 rounded-[6px] bg-[#F5F4F0] border border-[rgba(17,18,20,0.09)] text-sm text-[#111214] focus:outline-none focus:border-[#111214]"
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
                    className={`w-full px-3.5 h-10 rounded-[6px] bg-[#F5F4F0] text-sm text-[#111214] focus:outline-none border ${
                      emailErr ? 'border-[#A8200D]' : 'border-[rgba(17,18,20,0.09)] focus:border-[#111214]'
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
                  className="flex-1 px-3.5 h-10 rounded-[6px] bg-[#F5F4F0] border border-[rgba(17,18,20,0.09)] text-sm text-[#111214] focus:outline-none focus:border-[#111214]"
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
                  className="cta-primary justify-center disabled:opacity-60 disabled:cursor-not-allowed"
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
