import React, { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandMark } from './BrandMark';

export function Navbar({ activePage = 'landing', healthStatus = 'ok', sessionUser = null, onLogout }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuBtnRef = useRef(null);
  const drawerRef = useRef(null);
  const isAdmin = Boolean(sessionUser && sessionUser.is_admin === true);
  const userLabel = sessionUser
    ? (sessionUser.name || sessionUser.email || 'Workspace').split('@')[0]
    : '';
  const userTier = sessionUser ? String(sessionUser.tier || 'starter').toUpperCase() : '';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const drawer = drawerRef.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const getFocusable = () =>
      drawer
        ? Array.from(drawer.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'))
        : [];

    const firstList = getFocusable();
    if (firstList[0]) firstList[0].focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileOpen(false);
        setTimeout(() => menuBtnRef.current?.focus(), 0);
        return;
      }
      if (e.key === 'Tab') {
        const els = getFocusable();
        if (!els.length) return;
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  const navItems = [
    { label: 'Flow', href: '/workflow', key: 'workflow' },
    { label: 'Compiler', href: '/compiler', key: 'compiler' },
    { label: 'Benchmarks', href: '/benchmarks', key: 'benchmarks' },
    { label: 'Incidents', href: '/incidents', key: 'incidents' },
    { label: 'Pricing', href: '/pricing', key: 'pricing' },
    { label: 'Docs', href: '/docs', key: 'docs' },
  ];

  const mobileNavItems = [
    { label: 'Live Flow', href: '/workflow' },
    { label: 'Docs', href: '/docs' },
    { label: 'Benchmarks', href: '/benchmarks' },
    { label: 'Pricing', href: '/pricing' },
    { label: 'Demo', href: '/demo' },
    { label: 'Status', href: '/status' },
    { label: 'Console', href: '/console' },
  ];

  return (
    <header id="nav" className={`fixed top-0 left-0 right-0 z-50 ${scrolled ? 'scrolled' : ''}`}>
      <div className="max-w-[1320px] mx-auto px-5 md:px-10 h-[60px] flex items-center justify-between gap-6">
        <a href="/" className="flex items-center gap-2.5 shrink-0" aria-label="mlopsde.me Home">
          <BrandMark size={24} />
          <span className="font-display font-semibold text-[15.5px] tracking-[-0.02em] text-[#111214]">
            mlopsde.me
          </span>
        </a>

        <nav className="hidden lg:flex items-center gap-7">
          {navItems.map((item) => {
            const active = activePage === item.key;
            return (
              <a
                key={item.label}
                href={item.href}
                className={`text-[13.5px] transition-colors ${
                  active ? 'text-[#111214] font-medium' : 'text-[#4D515A] hover:text-[#111214] font-normal'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-3">
          {sessionUser ? (
            <>
              <a
                href="/dashboard?tab=settings"
                className="inline-flex items-center gap-2 rounded-[6px] bg-white border border-[rgba(17,18,20,0.09)] px-3 h-9 text-[12px] text-[#111214] hover:border-[rgba(17,18,20,0.2)] transition-colors"
                title={sessionUser.email || 'Workspace settings'}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#135D33]" />
                <span className="font-medium max-w-[130px] truncate">{userLabel}</span>
                <span className="font-mono-tech text-[10px] font-semibold text-[#B9380D] uppercase">{userTier}</span>
              </a>
              <a
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#111214] hover:bg-[#27292E] text-white text-[13px] font-medium h-9 px-3.5 transition-colors"
                title={healthStatus === 'ok' ? 'Open Client Workspace' : 'Syncing'}
              >
                My Workspace
              </a>
              {isAdmin && (
                <a
                  href="/admin"
                  className="inline-flex items-center rounded-[6px] bg-white border border-[#C2410C]/40 text-[#B9380D] text-[12px] font-mono-tech font-medium h-9 px-3 transition-colors hover:bg-[#C2410C] hover:text-white"
                >
                  Admin
                </a>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="text-[13px] font-normal text-[#4D515A] hover:text-[#111214] px-2 h-9 cursor-pointer transition-colors"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <a
                href="/login"
                className="text-[13.5px] font-normal text-[#4D515A] hover:text-[#111214] transition-colors px-2 py-1.5"
              >
                Sign in
              </a>
              <a
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#111214] hover:bg-[#27292E] text-white text-[13px] font-medium h-9 px-3.5 transition-colors"
                title={healthStatus === 'ok' ? 'Control plane online' : 'Syncing'}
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
          className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[6px] text-[#111214] hover:bg-black/5 cursor-pointer"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="lg:hidden bg-[#F5F4F0] border-b border-[rgba(17,18,20,0.09)] px-5 py-4 space-y-1 shadow-sm max-h-[calc(100dvh-60px)] overflow-y-auto"
        >
          {mobileNavItems.map((item) => (
            <a
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="flex items-center min-h-[44px] px-2 rounded-[6px] text-[14px] font-medium text-[#111214] hover:bg-black/5"
            >
              {item.label}
            </a>
          ))}
          {sessionUser ? (
            <div className="pt-3 space-y-2 border-t border-[rgba(17,18,20,0.09)]">
              <div className="text-xs font-mono-tech text-[#4D515A]">
                Signed in: <strong className="text-[#111214]">{sessionUser.email || userLabel}</strong> ({userTier})
              </div>
              <div className="flex gap-2">
                <a href="/console" className="cta-ink flex-1 justify-center">
                  My Workspace
                </a>
                {isAdmin && (
                  <a href="/admin" className="cta-ash flex-1 justify-center">
                    Admin
                  </a>
                )}
                <button type="button" onClick={onLogout} className="cta-ash px-3 justify-center">
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-3 flex gap-2 border-t border-[rgba(17,18,20,0.09)]">
              <a href="/login" className="cta-ash flex-1 justify-center">
                Sign in
              </a>
              <a href="/console" className="cta-ink flex-1 justify-center">
                Console
              </a>
            </div>
          )}
        </div>
      )}
      {activePage === 'landing' && (
        <div
          className="h-px w-full bg-[#C2410C]/65 scrollite-rule"
          aria-hidden="true"
        />
      )}
    </header>
  );
}
