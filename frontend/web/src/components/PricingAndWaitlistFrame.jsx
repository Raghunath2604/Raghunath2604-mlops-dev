import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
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

export function PricingAndWaitlistFrame({ standalone = false, sessionUser = null }) {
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
    <section id="pricing" className={`bg-white text-[#0D0F12] ${standalone ? 'pt-28 pb-24' : 'py-20 md:py-28'}`}>
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-10 space-y-16">
        <div className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[rgba(13,15,18,0.16)]">
            <div className="space-y-3">
              <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#595E67]">
                ■ Fleet Licensing
              </div>
              {standalone ? (
                <h1 className="hero-h font-normal text-[clamp(2.2rem,3.8vw,3.3rem)] leading-[1.05] tracking-[-0.03em]">
                  Scale from 10 pilot boards to 500 nodes.
                </h1>
              ) : (
                <h2 className="font-normal text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.06] tracking-[-0.03em]">
                  Scale from 10 pilot boards to 500 nodes.
                </h2>
              )}
            </div>

            <div role="group" aria-label="Billing currency" className="inline-flex border border-[rgba(13,15,18,0.28)] w-fit">
              {['USD', 'INR'].map((cur) => (
                <button
                  key={cur}
                  type="button"
                  aria-pressed={currency === cur}
                  onClick={() => setCurrency(cur)}
                  className={`seg-inline px-4 h-9 font-mono-tech text-[11px] uppercase tracking-[0.08em] cursor-pointer ${
                    currency === cur ? 'bg-[#0D0F12] text-[#F1EFE8]' : 'text-[#3F434A] hover:text-[#0D0F12]'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border border-[rgba(13,15,18,0.16)] divide-y md:divide-y-0 md:divide-x divide-[rgba(13,15,18,0.14)]">
            {PRICING_TIERS.map((tier) => {
              const activeTierNorm = String(sessionUser?.tier || '').toLowerCase();
              const isCurrent = Boolean(sessionUser) && (activeTierNorm === tier.key || (tier.key === 'starter' && (activeTierNorm === 'free' || activeTierNorm === '')));
              return (
                <div
                  key={tier.name}
                  className={`p-7 flex flex-col justify-between ${
                    tier.highlight ? 'bg-[#0D0F12] text-[#F1EFE8]' : 'bg-white text-[#0D0F12]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between font-mono-tech text-[11px] uppercase tracking-[0.12em]">
                      <span className={tier.highlight ? 'text-[#F1EFE8]/80' : 'text-[#595E67]'}>{tier.name}</span>
                      {isCurrent ? (
                        <span className="text-[#147A53]">Current</span>
                      ) : tier.badge ? (
                        <span className="text-[#F1EFE8]/70">Recommended</span>
                      ) : null}
                    </div>
                    <div className="mt-6 flex items-baseline gap-1.5">
                      <span className="font-normal text-[44px] leading-none tracking-[-0.03em] tabular-nums">
                        {currency === 'INR' ? (INR_PRICE_MAP[tier.key] || tier.price) : tier.price}
                      </span>
                      <span className={`font-mono-tech text-[11px] ${tier.highlight ? 'text-[#C9CDD4]' : 'text-[#595E67]'}`}>
                        {tier.period}
                      </span>
                    </div>
                    <div className={`mt-2 font-mono-tech text-[11.5px] ${tier.highlight ? 'text-[#F1EFE8]/75' : 'text-[#3F434A]'}`}>
                      {tier.devices}
                    </div>
                    <ul className={`mt-7 pt-6 border-t ${tier.highlight ? 'border-white/15 text-[#F1EFE8]/82' : 'border-[rgba(13,15,18,0.12)] text-[#3F434A]'} space-y-2.5 text-[13px]`}>
                      {tier.features.map((f) => (
                        <li key={f} className="leading-snug">&mdash; {f}</li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href={isCurrent ? '/dashboard?tab=settings' : tier.href}
                    className={`mt-8 w-full ${tier.highlight ? 'cta-light' : 'cta-outline'} justify-between`}
                  >
                    <span>{isCurrent ? 'Manage plan' : tier.cta}</span>
                    <ArrowRight size={13} />
                  </a>
                </div>
              );
            })}
          </div>

          <div className="pt-4 grid grid-cols-1 md:grid-cols-4 gap-6 border-t border-[rgba(13,15,18,0.14)] text-[13px]">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#595E67] pt-1">
              USAGE ADD-ONS
            </div>
            {USAGE_ADDONS.map((addon) => (
              <div key={addon.title} className="space-y-0.5">
                <div className="font-mono-tech text-[13px] font-medium text-[#0D0F12] tabular-nums">
                  {currency === 'INR' ? (INR_ADDON_MAP[addon.title] || addon.rate) : addon.rate}
                </div>
                <div className="text-[#0D0F12]">{addon.title}</div>
                <div className="font-serif-editorial text-[13px] text-[#595E67]">{addon.note}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Pilot inquiry row */}
        <div id="waitlist" className="pt-12 border-t border-[rgba(13,15,18,0.16)] grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-2">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#595E67]">■ Air-Gapped &amp; Enterprise Pilots</div>
            <h3 className="font-normal text-[24px] tracking-[-0.025em]">Request pilot onboarding.</h3>
            <p className="font-serif-editorial text-[15px] text-[#3F434A]">
              Direct setup with engineering in Bengaluru. Or inspect the Apache 2.0 daemon on GitHub first.
            </p>
          </div>

          <form onSubmit={handleWaitlistSubmit} className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input id="pilot-name" name="name" type="text" aria-label="Engineer or company name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name / organization" className="px-3.5 h-11 bg-white border border-[rgba(13,15,18,0.24)] text-[13.5px] focus:outline-none focus:border-[#0D0F12]" />
              <div>
                <input
                  id="pilot-email"
                  name="email"
                  type="email"
                  aria-label="Work email address"
                  required
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); if (emailErr) setEmailErr(''); }}
                  placeholder="you@company.com"
                  className={`w-full px-3.5 h-11 bg-white border text-[13.5px] focus:outline-none ${emailErr ? 'border-[#A12020]' : 'border-[rgba(13,15,18,0.24)] focus:border-[#0D0F12]'}`}
                />
                {emailErr && <div className="mt-1 text-[11px] text-[#A12020]">{emailErr}</div>}
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <select id="pilot-vertical" name="vertical" value={vertical} onChange={(e) => setVertical(e.target.value)} aria-label="Primary deployment vertical" className="flex-1 pl-3.5 pr-9 h-11 bg-white border border-[rgba(13,15,18,0.24)] text-[13.5px] focus:outline-none focus:border-[#0D0F12]">
                <option value="industrial-vision">Industrial Vision &amp; Factory Automation</option>
                <option value="drones-robotics">Autonomous Drones &amp; Field Robotics</option>
                <option value="clinical-imaging">Clinical Imaging &amp; Diagnostics</option>
                <option value="retail-pos">Retail Checkout &amp; Shelf Vision</option>
              </select>
              <button type="submit" disabled={submitting} className="cta-primary !h-11 !px-7 disabled:opacity-60">
                {submitting && <LoadingSpinner />}
                {submitting ? 'Sending...' : 'Request pilot'}
              </button>
            </div>
            {statusMsg && <div className="text-[13px] text-[#147A53] font-mono-tech">{statusMsg}</div>}
            {errorObj && <ErrorBanner error={errorObj} onDismiss={() => setErrorObj(null)} />}
          </form>
        </div>
      </div>
    </section>
  );
}
