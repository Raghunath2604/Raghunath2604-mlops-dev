import React, { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { joinWaitlist } from '../lib/api';
import { PRODUCT_CONFIG } from '../lib/productConfig';
import { ErrorBanner, LoadingSpinner, translateApiError, useToast, validateEmail } from './uiFeedback';

const PRICING_TIERS = PRODUCT_CONFIG.pricingTiers;
const USAGE_ADDONS = PRODUCT_CONFIG.usageAddons;
const INR_PRICE_MAP = { starter: '₹0', starter_pro: '₹3,999', growth: '₹7,999', team: '₹41,999' };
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
  const { pushToast } = useToast();

  React.useEffect(() => {
    if (sessionUser?.email && !email) setEmail(sessionUser.email);
    if (sessionUser?.name && !name) setName(sessionUser.name);
  }, [sessionUser]);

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
      const msg = pos ? `Registered at queue position #${pos}. Confirmation sent.` : 'Registered for pilot onboarding.';
      setStatusMsg(msg);
      pushToast(msg, 'ok');
      setEmail('');
      setName('');
    } catch (err) {
      setErrorObj(translateApiError(err, 'Could not submit request.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section id="pricing" className={`bg-[#F8F9FA] ${standalone ? 'pt-28 pb-20' : 'py-16 md:py-24'} border-b border-[#E2E8F0]`}>
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2">
              {standalone ? (
                <h1 className="hero-h font-semibold text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.1] tracking-[-0.03em] text-[#0F172A]">
                  Pricing
                </h1>
              ) : (
                <h2 className="font-semibold text-[clamp(1.6rem,2.5vw,2.05rem)] leading-[1.15] tracking-[-0.025em] text-[#0F172A]">
                  Pricing
                </h2>
              )}
              <p className="text-[15.5px] text-[#475569] max-w-[520px]">
                Free up to 10 physical nodes. Paid plans include a 14-day trial and optional
                self-hosted deployment for air-gapped sites.
              </p>
            </div>

            <div role="group" aria-label="Billing currency" className="inline-flex rounded-[6px] bg-white border border-[#CBD5E1] p-0.5 text-[12px] w-fit">
              {['USD', 'INR'].map((cur) => (
                <button
                  key={cur}
                  type="button"
                  aria-pressed={currency === cur}
                  onClick={() => setCurrency(cur)}
                  className={`seg-inline px-3 h-8 rounded-[4px] cursor-pointer transition-colors ${
                    currency === cur ? 'bg-[#0F172A] text-white font-medium' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {cur === 'USD' ? 'USD ($)' : 'INR (₹)'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {PRICING_TIERS.map((tier) => {
              const activeTierNorm = String(sessionUser?.tier || '').toLowerCase();
              const isCurrent =
                Boolean(sessionUser) &&
                (activeTierNorm === tier.key || (tier.key === 'starter' && (activeTierNorm === 'free' || activeTierNorm === '')));
              return (
                <div
                  key={tier.name}
                  className={`rounded-[8px] p-6 flex flex-col justify-between bg-white ${
                    isCurrent
                      ? 'border-2 border-[#047857]'
                      : tier.highlight
                      ? 'border-2 border-[#1D4ED8]'
                      : 'border border-[#E2E8F0]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h3 className="font-semibold text-[15.5px] text-[#0F172A]">{tier.name}</h3>
                      {isCurrent ? (
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#ECFDF5] text-[#047857] text-[11px] font-medium">Current</span>
                      ) : tier.badge ? (
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-medium">Popular</span>
                      ) : null}
                    </div>

                    <div className="flex items-baseline gap-1">
                      <span className="font-semibold text-[38px] leading-none tracking-[-0.03em] text-[#0F172A] tabular-nums">
                        {currency === 'INR' ? (INR_PRICE_MAP[tier.key] || tier.price) : tier.price}
                      </span>
                      <span className="text-[13px] text-[#64748B]">{tier.period}</span>
                    </div>
                    <div className="mt-1.5 text-[13px] font-medium text-[#1D4ED8]">{tier.devices}</div>

                    <ul className="mt-5 pt-5 border-t border-[#F1F5F9] space-y-2.5 text-[13px] text-[#475569]">
                      {tier.features.map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <Check size={14} className="text-[#047857] shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href={isCurrent ? '/dashboard?tab=settings' : tier.href}
                    className={`mt-6 w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-[6px] font-medium text-[13.5px] transition-colors ${
                      isCurrent
                        ? 'bg-[#047857] hover:bg-[#065F46] text-white'
                        : tier.highlight
                        ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                        : 'bg-white border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8F9FA]'
                    }`}
                  >
                    {isCurrent ? 'Manage plan' : tier.cta} <ArrowRight size={13} />
                  </a>
                </div>
              );
            })}
          </div>

          <div className="rounded-[8px] bg-white border border-[#E2E8F0] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="text-[13px]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">USAGE ADD-ONS</div>
              <div className="text-[#64748B]">Billed only when you exceed included storage or bandwidth.</div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 max-w-[720px]">
              {USAGE_ADDONS.map((addon) => (
                <div key={addon.title} className="rounded-[6px] bg-[#F8F9FA] border border-[#E2E8F0] px-3.5 py-2.5">
                  <div className="font-mono-tech text-[12px] font-semibold text-[#0F172A] tabular-nums">
                    {currency === 'INR' ? (INR_ADDON_MAP[addon.title] || addon.rate) : addon.rate}
                  </div>
                  <div className="text-[12px] text-[#0F172A]">{addon.title}</div>
                  <div className="text-[11px] text-[#64748B]">{addon.note}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="waitlist" className="bg-white py-16 md:py-20">
        <span id="wl" />
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-6 space-y-4">
            <h2 className="font-semibold text-[24px] text-[#0F172A] tracking-[-0.025em]">
              Read the agent source before installing
            </h2>
            <p className="text-[14.5px] text-[#475569] leading-relaxed max-w-[500px]">
              The static Go binary (<code className="font-mono-tech text-[12.5px] bg-[#F1F5F9] px-1 rounded">mlopsd</code>),{' '}
              <code className="font-mono-tech text-[12.5px] bg-[#F1F5F9] px-1 rounded">bsdiff4</code> patcher,
              and hardware probes are Apache 2.0 on GitHub with published SHA-256 checksums.
            </p>
            <div className="flex flex-wrap gap-3 text-[13.5px] pt-1">
              <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev" target="_blank" rel="noreferrer" className="cta-secondary !h-9 !text-[13px]">
                View on GitHub
              </a>
              <a href="/install.sh" className="cta-secondary !h-9 !text-[13px]">
                Inspect install.sh
              </a>
              <a href="/incidents" className="cta-secondary !h-9 !text-[13px]">
                Incident log
              </a>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-[8px] border border-[#E2E8F0] bg-[#F8F9FA] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-[15px] text-[#0F172A]">Ask about an air-gapped pilot</h3>
              <a href={sessionUser ? '/dashboard?tab=settings' : '/login'} className="text-[12.5px] text-[#1D4ED8] hover:underline">
                {sessionUser ? 'Manage workspace' : 'Or start self-serve'}
              </a>
            </div>

            <form onSubmit={handleWaitlistSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  aria-label="Engineer or company name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Name / company"
                  className="px-3 h-10 rounded-[6px] bg-white border border-[#CBD5E1] text-[13.5px] text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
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
                    placeholder="you@company.com"
                    aria-invalid={Boolean(emailErr)}
                    className={`w-full px-3 h-10 rounded-[6px] bg-white text-[13.5px] text-[#0F172A] focus:outline-none border ${
                      emailErr ? 'border-[#B91C1C]' : 'border-[#CBD5E1] focus:border-[#1D4ED8]'
                    }`}
                  />
                  {emailErr && <div className="mt-1 text-[11px] text-[#B91C1C]">{emailErr}</div>}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  value={vertical}
                  onChange={(e) => setVertical(e.target.value)}
                  aria-label="Primary deployment vertical"
                  className="flex-1 px-3 h-10 rounded-[6px] bg-white border border-[#CBD5E1] text-[13.5px] text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option value="industrial-vision">Industrial Vision &amp; Factory Automation</option>
                  <option value="drones-robotics">Autonomous Drones &amp; Field Robotics</option>
                  <option value="clinical-imaging">Clinical Imaging &amp; Diagnostics</option>
                  <option value="retail-pos">Retail Checkout &amp; Shelf Vision</option>
                </select>
                <button type="submit" disabled={submitting} className="cta-primary justify-center disabled:opacity-60">
                  {submitting && <LoadingSpinner />}
                  {submitting ? 'Sending...' : 'Request pilot'}
                </button>
              </div>
            </form>

            {statusMsg && <div className="p-3 rounded-[6px] bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[12.5px]">{statusMsg}</div>}
            {errorObj && <ErrorBanner error={errorObj} onDismiss={() => setErrorObj(null)} />}
          </div>
        </div>
      </section>
    </>
  );
}
