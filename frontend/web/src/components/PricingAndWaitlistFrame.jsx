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
  const [roiFleet, setRoiFleet] = useState(50);
  const [roiIncidents, setRoiIncidents] = useState(2);
  const [roiTruckCost, setRoiTruckCost] = useState(1500);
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
      const msg = pos ? `Request received (#${pos}). We'll reply from hello@mlopsde.me.` : 'Request received. Confirmation sent.';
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
      {/* 1. Clean Studio Pricing Band (zero wireframe soup; INR pass-through preserved) */}
      <section id="pricing" className={`bg-white text-[#0D0F12] ${standalone ? 'pt-32 pb-20' : 'py-24 md:py-28'}`}>
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8 space-y-14">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3">
              {standalone ? (
                <h1 className="hero-h font-bold text-[clamp(2.3rem,3.8vw,3.3rem)] leading-[1.08] tracking-[-0.025em]">
                  Transparent <span className="brand-pill">pricing</span> for fleets.
                </h1>
              ) : (
                <h2 className="font-bold text-[clamp(2.1rem,3.4vw,3rem)] leading-[1.1] tracking-[-0.025em]">
                  Scale from 10 boards to <span className="brand-pill">500 nodes.</span>
                </h2>
              )}
              <p className="text-[16.5px] text-[#475060]">
                Downgrade cleanly anytime — field nodes keep running offline without lockout.
              </p>
            </div>

            <div role="group" aria-label="Billing currency" className="inline-flex bg-[#F6F7F9] border border-[#E2E6EC] p-1 rounded-full w-fit">
              {['USD', 'INR'].map((cur) => (
                <button
                  key={cur}
                  type="button"
                  aria-pressed={currency === cur}
                  onClick={() => setCurrency(cur)}
                  className={`seg-inline px-5 h-9 rounded-full text-[12.5px] font-bold tracking-[0.04em] cursor-pointer transition-all active:scale-[0.95] ${
                    currency === cur ? 'bg-[#0D0F12] text-white' : 'text-[#475060] hover:text-[#0D0F12]'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {PRICING_TIERS.map((tier) => {
              const activeTierNorm = String(sessionUser?.tier || '').toLowerCase();
              const isCurrent = Boolean(sessionUser) && (activeTierNorm === tier.key || (tier.key === 'starter' && (activeTierNorm === 'free' || activeTierNorm === '')));
              const baseHref = isCurrent ? '/dashboard?tab=settings' : tier.href;
              const targetHref = !isCurrent && currency === 'INR' && baseHref.includes('upgrade=')
                ? `${baseHref}&currency=INR`
                : baseHref;

              return (
                <div
                  key={tier.name}
                  data-gsap-reveal
                  className={`rounded-[16px] p-8 flex flex-col justify-between transition-transform duration-200 hover:-translate-y-1 ${
                    tier.highlight ? 'bg-[#0F141E] text-white border border-[#FD562A]/40' : 'bg-[#F6F7F9] text-[#0D0F12] border border-[#E2E6EC]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-bold text-[14px] ${tier.highlight ? 'text-white' : 'text-[#0D0F12]'}`}>{tier.name}</span>
                      {isCurrent ? (
                        <span className="text-[11px] font-bold uppercase tracking-[0.06em] px-2.5 py-1 rounded-full bg-[#147A53] text-white">Current</span>
                      ) : tier.badge ? (
                        <span className="text-[11px] font-bold uppercase tracking-[0.06em] px-2.5 py-1 rounded-full bg-[#D93D16] text-white">Popular</span>
                      ) : null}
                    </div>
                    <div className="mt-6 flex items-baseline gap-1.5">
                      <span className="font-bold text-[44px] leading-none tracking-[-0.03em] tabular-nums">
                        {currency === 'INR' ? (INR_PRICE_MAP[tier.key] || tier.price) : tier.price}
                      </span>
                      <span className={`text-[13px] font-medium ${tier.highlight ? 'text-[#9AA4B2]' : 'text-[#646E7E]'}`}>
                        {tier.period}
                      </span>
                    </div>
                    <div className={`mt-2 text-[13.5px] font-semibold ${tier.highlight ? 'text-[#FD562A]' : 'text-[#475060]'}`}>
                      {tier.devices}
                    </div>
                    <ul className={`mt-6 pt-6 border-t ${tier.highlight ? 'border-white/10 text-[#CBD5E1]' : 'border-[#E2E6EC] text-[#475060]'} space-y-2.5 text-[13.5px]`}>
                      {tier.features.map((f) => (
                        <li key={f} className="leading-snug">&mdash; {f}</li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href={targetHref}
                    className={`mt-8 w-full ${tier.highlight ? 'cta-brand' : 'cta-outline'} justify-between`}
                  >
                    <span>{isCurrent ? 'Manage plan' : tier.cta}</span>
                    <ArrowRight size={14} />
                  </a>
                </div>
              );
            })}
          </div>

          <div className="pt-6 grid grid-cols-1 md:grid-cols-4 gap-6 border-t border-[#E5E7EB] text-[13.5px]">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#666B75] pt-1 font-semibold">
              USAGE ADD-ONS
            </div>
            {USAGE_ADDONS.map((addon) => (
              <div key={addon.title} className="space-y-0.5">
                <div className="font-bold text-[15px] text-[#0D0F12] tabular-nums">
                  {currency === 'INR' ? (INR_ADDON_MAP[addon.title] || addon.rate) : addon.rate}
                </div>
                <div className="font-medium text-[#0D0F12]">{addon.title}</div>
                <div className="text-[13px] text-[#666B75]">{addon.note}</div>
              </div>
            ))}
          </div>

          {/* Enterprise & Annual Invoicing Strip + Illustrative ROI Calculator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
            <div className="lg:col-span-5 rounded-[16px] bg-[#0F141E] text-white p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#FD562A] font-semibold">Annual &amp; Enterprise</div>
                <h3 className="font-display font-bold text-[22px] leading-tight">Need VPC / Air-Gapped or annual billing?</h3>
                <p className="text-[14px] text-[#B4BECC] leading-relaxed">
                  Annual prepay includes <strong className="text-white">2 months free</strong> via invoice (USD/INR). Self-hosted Docker Compose &amp; Kubernetes Helm chart included for air-gapped fleets.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <a href="/#get-in-touch" className="cta-brand !h-[42px] !px-5 !text-[13.5px]">Request annual / Enterprise quote</a>
                <a href="/vs-balena" className="inline-flex items-center h-[42px] px-4 rounded-full border border-white/25 text-[13px] font-semibold text-white hover:border-[#FD562A] hover:text-[#FD562A] transition-colors active:scale-[0.97]">Compare vs. Balena / Mender</a>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-[16px] bg-[#F7F7F9] border border-[#E5E7EB] p-7 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#666B75]">Truck-Roll ROI Estimator (Illustrative)</div>
                  <div className="font-display font-bold text-[19px] text-[#0D0F12]">Compare avoided site visits against platform spend</div>
                </div>
                <div className="text-right">
                  <div className="font-display font-bold text-[26px] leading-none text-[#135D33] tabular-nums">
                    ${Math.max(0, roiIncidents * roiTruckCost - ((roiFleet <= 10 ? 0 : roiFleet <= 25 ? 49 : roiFleet <= 50 ? 99 : Math.ceil(roiFleet / 500) * 499) * 12)).toLocaleString()}/yr
                  </div>
                  <div className="text-[11.5px] text-[#666B75] mt-1">Est. net savings (USD, illustrative only)</div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
                <label className="space-y-1.5">
                  <span className="font-semibold text-[#0D0F12]">Fleet size: <strong className="tabular-nums">{roiFleet}</strong> devices</span>
                  <input type="range" min="10" max="500" step="10" value={roiFleet} onChange={(e) => setRoiFleet(Number(e.target.value))} className="w-full min-h-[28px] cursor-pointer accent-[#0D0F12]" />
                </label>
                <label className="space-y-1.5">
                  <span className="font-semibold text-[#0D0F12]">Avoided rollbacks/yr: <strong className="tabular-nums">{roiIncidents}</strong></span>
                  <input type="range" min="1" max="12" step="1" value={roiIncidents} onChange={(e) => setRoiIncidents(Number(e.target.value))} className="w-full min-h-[28px] cursor-pointer accent-[#0D0F12]" />
                </label>
                <label className="space-y-1.5">
                  <span className="font-semibold text-[#0D0F12]">Cost / truck roll: <strong className="tabular-nums">${roiTruckCost.toLocaleString()}</strong></span>
                  <input type="range" min="500" max="5000" step="250" value={roiTruckCost} onChange={(e) => setRoiTruckCost(Number(e.target.value))} className="w-full min-h-[28px] cursor-pointer accent-[#0D0F12]" />
                </label>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Clean Pilot & Contact Close Band (#F6F7F9) */}
      <section id="get-in-touch" className="bg-[#F6F7F9] text-[#0D0F12] py-20 md:py-28 border-t border-[#E2E6EC]">
        <div id="waitlist" className="max-w-[1320px] mx-auto px-6 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-6 space-y-6">
            <h2 className="font-bold text-[clamp(2.2rem,3.6vw,3.15rem)] leading-[1.12] tracking-[-0.025em] text-[#0D0F12]">
              Partner with us
              <br />
              <span className="brand-pill">to build</span> reliable edge AI
            </h2>
            <p className="text-[17px] leading-[1.55] text-[#475060] max-w-[460px]">
              Running Jetson, Raspberry Pi 5 + Hailo-8, or RK3588 fleets in production? Tell us about
              your boards and we&apos;ll help set up a free 10-device pilot directly from Bengaluru.
            </p>
            <div className="pt-2 text-[14.5px] text-[#4B505A]">
              Direct engineering email:{' '}
              <a href={`mailto:${PRODUCT_CONFIG.brand.emails.general}`} className="inline-flex items-center min-h-[24px] font-semibold text-[#0D0F12] underline underline-offset-4">
                {PRODUCT_CONFIG.brand.emails.general}
              </a>
            </div>
          </div>

          <form onSubmit={handleWaitlistSubmit} className="lg:col-span-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                id="pilot-name"
                name="name"
                type="text"
                autoComplete="name"
                aria-label="Engineer or company name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name / Organization"
                className="w-full h-[54px] px-4 bg-white border border-[#D4D7DD] rounded-[6px] text-[15px] text-[#0D0F12] placeholder:text-[#5E6572] focus:outline-none focus:border-[#0D0F12]"
              />
              <div>
                <input
                  id="pilot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  aria-label="Work email"
                  aria-invalid={Boolean(emailErr)}
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); if (emailErr) setEmailErr(''); }}
                  placeholder="Work Email *"
                  className={`w-full h-[54px] px-4 bg-white border rounded-[6px] text-[15px] text-[#0D0F12] placeholder:text-[#5E6572] focus:outline-none focus:border-[#0D0F12] ${
                    emailErr ? 'border-[#A12020]' : 'border-[#D4D7DD]'
                  }`}
                />
                {emailErr && <div className="text-[12px] text-[#A12020] mt-1">{emailErr}</div>}
              </div>
            </div>

            <select
              id="pilot-vertical"
              name="vertical"
              aria-label="Deployment focus"
              value={vertical}
              onChange={(e) => setVertical(e.target.value)}
              className="w-full h-[54px] px-4 bg-white border border-[#D4D7DD] rounded-[6px] text-[15px] text-[#0D0F12] focus:outline-none focus:border-[#0D0F12]"
            >
              <option value="industrial-vision">Industrial Vision &amp; Factory Automation</option>
              <option value="autonomous-drones">Autonomous Drones &amp; Field Robotics</option>
              <option value="medical-edge">Medical Edge Carts &amp; Imaging</option>
              <option value="retail-vision">Multi-Site Retail Vision Analytics</option>
              <option value="airgapped-enterprise">Air-Gapped On-Premises Pilot</option>
            </select>

            {errorObj && <ErrorBanner error={errorObj} onDismiss={() => setErrorObj(null)} />}
            {statusMsg && (
              <div className="px-4 py-3 rounded-[6px] bg-[#DFF3E4] text-[#135D33] text-[14px] font-medium">
                {statusMsg}
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="cta-primary !h-[54px] !px-10 !text-[15.5px] disabled:opacity-60"
              >
                {submitting ? <><LoadingSpinner size={15} /> Sending…</> : 'Submit'}
              </button>
            </div>
          </form>
        </div>
      </section>
    </>
  );
}
