import React, { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { useReducedMotion, useScrollProgressBar } from '../lib/useScrollMotion';

export function Navbar({ activePage = 'landing', healthStatus = 'ok', sessionUser = null, onLogout }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const menuBtnRef = useRef(null);
  const progressRef = useRef(null);
  const introVideoRef = useRef(null);
  const reduced = useReducedMotion();
  const isAdmin = Boolean(sessionUser && sessionUser.is_admin === true);
  const userLabel = sessionUser ? (sessionUser.name || sessionUser.email || 'Workspace').split('@')[0] : '';

  const isLandingNight = activePage === 'landing' && !scrolled;

  useScrollProgressBar(progressRef);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!introOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setIntroOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [introOpen]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setTimeout(() => menuBtnRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  const navItems = [
    { label: 'Solutions', href: '/#solutions', key: 'solutions' },
    { label: 'Silicon', href: '/#silicon', key: 'silicon' },
    { label: 'Pricing', href: '/pricing', key: 'pricing' },
    { label: 'Docs', href: '/docs', key: 'docs' },
    { label: 'GitHub', href: 'https://github.com/Raghunath2604/Raghunath2604-mlops-dev', key: 'github', external: true },
  ];

  return (
    <header
      id="nav"
      className={`fixed top-0 left-0 right-0 z-50 h-[72px] ${activePage === 'landing' ? 'nav-night' : ''} ${scrolled ? 'scrolled' : ''}`}
    >
      <div className="max-w-[1320px] h-full mx-auto px-6 sm:px-8 flex items-center justify-between gap-6">
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/"
            className={`group flex items-center gap-2.5 shrink-0 transition-colors ${isLandingNight ? 'text-[#F2F4F8]' : 'text-[#0D0F12]'}`}
            aria-label="mlopsde.me Home"
          >
            <BrandMark size={28} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-105" />
            <span className="font-display font-bold text-[18px] tracking-[-0.03em]">mlopsde.me</span>
          </a>
          {!reduced && (
            <button
              type="button"
              onClick={() => setIntroOpen(true)}
              aria-label="Play logo formation animation"
              title="Play logo animation"
              className={`seg-inline hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full cursor-pointer transition-all active:scale-90 ${
                isLandingNight
                  ? 'text-white/60 hover:text-[#FD562A] hover:bg-white/10'
                  : 'text-[#646E7E] hover:text-[#FD562A] hover:bg-[#FD562A]/10'
              }`}
            >
              <svg width="8" height="9" viewBox="0 0 8 9" fill="currentColor" aria-hidden="true">
                <path d="M1 0.8L7.5 4.5L1 8.2V0.8Z" />
              </svg>
            </button>
          )}
        </div>

        <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
          {navItems.map((item) => (
            <a
              key={item.label}
              href={item.href}
              {...(item.external ? { target: '_blank', rel: 'noreferrer' } : {})}
              className={`inline-flex items-center min-h-[32px] text-[14px] transition-colors ${
                isLandingNight
                  ? 'text-white/75 hover:text-white font-medium'
                  : activePage === item.key
                    ? 'text-[#0D0F12] font-semibold'
                    : 'text-[#475060] font-medium hover:text-[#0D0F12]'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-4">
          {sessionUser ? (
            <>
              <a
                href="/dashboard?tab=settings"
                className={`inline-flex items-center min-h-[32px] text-[13px] max-w-[130px] truncate font-medium ${isLandingNight ? 'text-white/80 hover:text-white' : 'text-[#475060] hover:text-[#0D0F12]'}`}
              >
                {userLabel}
              </a>
              {isAdmin && (
                <a href="/admin" className={`inline-flex items-center min-h-[32px] text-[13px] font-medium ${isLandingNight ? 'text-white/80 hover:text-white' : 'text-[#475060] hover:text-[#0D0F12]'}`}>
                  Admin
                </a>
              )}
              <button
                type="button"
                onClick={onLogout}
                className={`inline-flex items-center min-h-[32px] text-[13px] font-medium cursor-pointer active:scale-95 transition-transform ${isLandingNight ? 'text-white/65 hover:text-white' : 'text-[#646E7E] hover:text-[#0D0F12]'}`}
              >
                Sign out
              </button>
              <a
                href="/dashboard"
                className="cta-brand !h-[40px] !px-5 !text-[14px]"
                title={healthStatus === 'ok' ? 'Workspace online' : 'Syncing'}
              >
                My Workspace
              </a>
            </>
          ) : (
            <>
              <a
                href="/login"
                className={`inline-flex items-center min-h-[32px] text-[14px] font-medium transition-colors ${isLandingNight ? 'text-white/80 hover:text-white' : 'text-[#475060] hover:text-[#0D0F12]'}`}
              >
                Sign in
              </a>
              <a href="/#get-in-touch" className="cta-brand !h-[40px] !px-5 !text-[14px]">
                Get in touch
              </a>
            </>
          )}
        </div>

        <button
          ref={menuBtnRef}
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className={`md:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center cursor-pointer active:scale-95 transition-transform ${isLandingNight ? 'text-white' : 'text-[#0D0F12]'}`}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Ignition Vermilion scroll progress hairline */}
      <div
        ref={progressRef}
        aria-hidden="true"
        className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#FD562A] origin-left pointer-events-none"
        style={{ transform: 'scaleX(0)' }}
      />

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="md:hidden bg-white border-b border-[#E2E6EC] shadow-xl px-6 py-4 space-y-1 text-[#0D0F12]"
        >
          {[...navItems, { label: 'Compare', href: '/vs-balena' }, { label: 'Compiler', href: '/compiler' }, { label: 'Benchmarks', href: '/benchmarks' }, { label: 'Status', href: '/status' }].map((item) => (
            <a
              key={item.label}
              href={item.href}
              {...(item.external ? { target: '_blank', rel: 'noreferrer' } : {})}
              onClick={() => setMobileOpen(false)}
              className="flex items-center min-h-[48px] text-[15px] font-medium text-[#0D0F12] border-b border-[#E9EDF2] last:border-0"
            >
              {item.label}
            </a>
          ))}
          <div className="pt-4 flex gap-3">
            {sessionUser ? (
              <>
                <a href="/dashboard" className="cta-brand flex-1">My Workspace</a>
                <button type="button" onClick={onLogout} className="cta-outline px-4">Sign out</button>
              </>
            ) : (
              <>
                <a href="/login" className="cta-outline flex-1">Sign in</a>
                <a href="/#get-in-touch" onClick={() => setMobileOpen(false)} className="cta-brand flex-1">Get in touch</a>
              </>
            )}
          </div>
        </div>
      )}

      {introOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="mlopsde.me logo formation animation"
          className="fixed inset-0 z-[100] bg-[#0A0D12] flex flex-col items-center justify-center p-6"
          onClick={() => setIntroOpen(false)}
        >
          <button
            type="button"
            onClick={() => setIntroOpen(false)}
            aria-label="Close logo animation"
            className="seg-inline absolute top-6 right-6 w-10 h-10 rounded-full border border-white/25 text-white hover:border-[#FD562A] hover:text-[#FD562A] inline-flex items-center justify-center cursor-pointer active:scale-90 transition-all"
          >
            <X size={18} />
          </button>
          <video
            ref={introVideoRef}
            src="/videos/logo-formation.mp4?v=1"
            poster="/videos/logo-formation-poster.webp?v=1"
            autoPlay
            muted
            playsInline
            onEnded={() => setTimeout(() => setIntroOpen(false), 600)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[960px] h-auto rounded-2xl"
          />
          <div className="mt-6 flex items-center gap-3 text-[#F2F4F8]">
            <BrandMark size={30} boxed={false} />
            <span className="font-display font-bold text-[24px] tracking-[-0.03em]">mlopsde.me</span>
          </div>
          <p className="mt-2 text-[14px] text-[#F2F4F8]/65">Where models meet reality.</p>
        </div>
      )}
    </header>
  );
}
