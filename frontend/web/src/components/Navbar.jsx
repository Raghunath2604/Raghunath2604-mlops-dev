import React, { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandMark } from './BrandMark';

export function Navbar({ activePage = 'landing', healthStatus = 'ok', sessionUser = null, onLogout }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuBtnRef = useRef(null);
  const drawerRef = useRef(null);
  const isAdmin = Boolean(sessionUser && sessionUser.is_admin === true);
  const userLabel = sessionUser ? (sessionUser.name || sessionUser.email || 'Workspace').split('@')[0] : '';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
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
    { label: 'Silicon', href: '/#silicon', key: 'silicon' },
    { label: 'Architecture', href: '/workflow', key: 'workflow' },
    { label: 'Compiler', href: '/compiler', key: 'compiler' },
    { label: 'Pricing', href: '/pricing', key: 'pricing' },
    { label: 'Docs', href: '/docs', key: 'docs' },
  ];

  const hasDarkHero = activePage === 'landing' || activePage === 'benchmarks' || activePage === 'incidents';
  const isSolidNav = scrolled || !hasDarkHero;

  return (
    <header id="nav" className={`fixed top-0 left-0 right-0 z-50 px-3 sm:px-6 pt-3 sm:pt-4 pointer-events-none ${isSolidNav ? 'scrolled' : ''}`}>
      <div
        id="nav-capsule"
        className="max-w-[1360px] mx-auto h-[52px] px-4 sm:px-5 rounded-[4px] flex items-center justify-between gap-6 pointer-events-auto"
      >
        <a href="/" className="flex items-center gap-2.5 shrink-0 text-[#F1EFE8]" aria-label="mlopsde.me Home">
          <BrandMark size={20} inverse />
          <span className="font-medium text-[14.5px] tracking-[-0.02em]">mlopsde.me</span>
        </a>

        <nav className="hidden lg:flex items-center gap-7" aria-label="Primary navigation">
          {navItems.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className={`text-[13.5px] transition-colors ${
                activePage === item.key ? 'text-[#F1EFE8] font-medium' : 'text-[#F1EFE8]/72 hover:text-[#F1EFE8]'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-4">
          {sessionUser ? (
            <>
              <a href="/dashboard?tab=settings" className="text-[12.5px] font-mono-tech text-[#F1EFE8]/75 hover:text-[#F1EFE8] max-w-[140px] truncate">
                {userLabel}
              </a>
              {isAdmin && (
                <a href="/admin" className="text-[12px] font-mono-tech text-[#F1EFE8]/75 hover:text-[#F1EFE8]">
                  Admin
                </a>
              )}
              <button type="button" onClick={onLogout} className="text-[12.5px] text-[#F1EFE8]/65 hover:text-[#F1EFE8] cursor-pointer">
                Sign out
              </button>
              <a
                href="/dashboard"
                className="inline-flex items-center h-[32px] px-3.5 rounded-[2px] bg-[#F1EFE8] hover:bg-white text-[#0D0F12] text-[12.5px] font-medium transition-colors"
                title={healthStatus === 'ok' ? 'Workspace online' : 'Syncing'}
              >
                My Workspace
              </a>
            </>
          ) : (
            <>
              <a href="/login" className="text-[13px] text-[#F1EFE8]/75 hover:text-[#F1EFE8] transition-colors">
                Sign in
              </a>
              <a
                href="/dashboard"
                className="inline-flex items-center h-[32px] px-3.5 rounded-[2px] bg-[#F1EFE8] hover:bg-white text-[#0D0F12] text-[12.5px] font-medium transition-colors"
              >
                Console
              </a>
            </>
          )}
        </div>

        <button
          ref={menuBtnRef}
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#F1EFE8] cursor-pointer"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="lg:hidden pointer-events-auto mt-2 mx-auto max-w-[1360px] bg-[#0D0F12] border border-white/15 rounded-[2px] px-5 py-4 space-y-1"
        >
          {[...navItems, { label: 'Benchmarks', href: '/benchmarks' }, { label: 'Incidents', href: '/incidents' }, { label: 'Status', href: '/status' }].map((item) => (
            <a
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="flex items-center min-h-[44px] text-[14px] text-[#F1EFE8]/85 hover:text-white border-b border-white/8 last:border-0"
            >
              {item.label}
            </a>
          ))}
          <div className="pt-3 flex gap-2">
            {sessionUser ? (
              <>
                <a href="/dashboard" className="cta-light flex-1">My Workspace</a>
                <button type="button" onClick={onLogout} className="cta-outline-dark px-4">Sign out</button>
              </>
            ) : (
              <>
                <a href="/login" className="cta-outline-dark flex-1">Sign in</a>
                <a href="/dashboard" className="cta-light flex-1">Console</a>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
