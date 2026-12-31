import React, { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { useScrollProgressBar } from '../lib/useScrollMotion';

export function Navbar({ activePage = 'landing', healthStatus = 'ok', sessionUser = null, onLogout }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuBtnRef = useRef(null);
  const progressRef = useRef(null);
  const isAdmin = Boolean(sessionUser && sessionUser.is_admin === true);
  const userLabel = sessionUser ? (sessionUser.name || sessionUser.email || 'Workspace').split('@')[0] : '';

  useScrollProgressBar(progressRef);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
  ];

  return (
    <header id="nav" className={`fixed top-0 left-0 right-0 z-50 h-[72px] ${scrolled ? 'scrolled' : ''}`}>
      <div className="max-w-[1320px] h-full mx-auto px-5 sm:px-8 flex items-center justify-between gap-6">
        <a href="/" className="flex items-center gap-2.5 shrink-0 text-[#0D0F12]" aria-label="mlopsde.me Home">
          <BrandMark size={24} />
          <span className="font-display font-bold text-[18px] tracking-[-0.03em]">mlopsde.me</span>
        </a>

        <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
          {navItems.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className={`text-[14px] transition-colors ${
                activePage === item.key ? 'text-[#0D0F12] font-semibold' : 'text-[#4B505A] font-medium hover:text-[#0D0F12]'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-4">
          {sessionUser ? (
            <>
              <a href="/dashboard?tab=settings" className="text-[13px] text-[#4B505A] hover:text-[#0D0F12] max-w-[130px] truncate font-medium">
                {userLabel}
              </a>
              {isAdmin && (
                <a href="/admin" className="text-[13px] font-medium text-[#4B505A] hover:text-[#0D0F12]">
                  Admin
                </a>
              )}
              <button type="button" onClick={onLogout} className="text-[13px] font-medium text-[#666B75] hover:text-[#0D0F12] cursor-pointer">
                Sign out
              </button>
              <a
                href="/dashboard"
                className="cta-amber !h-[42px] !px-5 !text-[14px]"
                title={healthStatus === 'ok' ? 'Workspace online' : 'Syncing'}
              >
                My Workspace
              </a>
            </>
          ) : (
            <>
              <a href="/login" className="text-[14px] font-medium text-[#4B505A] hover:text-[#0D0F12] transition-colors">
                Sign in
              </a>
              <a href="/#get-in-touch" className="cta-amber !h-[44px] !px-6 !text-[14.5px]">
                Get in touch
              </a>
            </>
          )}
        </div>

        <button
          ref={menuBtnRef}
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#0D0F12] cursor-pointer"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Subtle Signal Amber scroll progress hairline */}
      <div
        ref={progressRef}
        aria-hidden="true"
        className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#FDB913] origin-left pointer-events-none"
        style={{ transform: 'scaleX(0)' }}
      />

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="md:hidden bg-white border-b border-[#E5E5E5] shadow-lg px-5 py-4 space-y-1"
        >
          {[...navItems, { label: 'Architecture', href: '/workflow' }, { label: 'Benchmarks', href: '/benchmarks' }, { label: 'Status', href: '/status' }].map((item) => (
            <a
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="flex items-center min-h-[44px] text-[15px] font-medium text-[#0D0F12] border-b border-[#F0F1F4] last:border-0"
            >
              {item.label}
            </a>
          ))}
          <div className="pt-3 flex gap-2.5">
            {sessionUser ? (
              <>
                <a href="/dashboard" className="cta-amber flex-1">My Workspace</a>
                <button type="button" onClick={onLogout} className="cta-outline px-4">Sign out</button>
              </>
            ) : (
              <>
                <a href="/login" className="cta-outline flex-1">Sign in</a>
                <a href="/#get-in-touch" onClick={() => setMobileOpen(false)} className="cta-amber flex-1">Get in touch</a>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
