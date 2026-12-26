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
    const onScroll = () => setScrolled(window.scrollY > 16);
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
    { label: 'Compiler', href: '/compiler', key: 'compiler' },
    { label: 'Workflow', href: '/workflow', key: 'workflow' },
    { label: 'Benchmarks', href: '/benchmarks', key: 'benchmarks' },
    { label: 'Incidents', href: '/incidents', key: 'incidents' },
    { label: 'Pricing', href: '/pricing', key: 'pricing' },
    { label: 'Docs', href: '/docs', key: 'docs' },
  ];

  const mobileNavItems = [
    { label: 'Compiler', href: '/compiler' },
    { label: 'Workflow', href: '/workflow' },
    { label: 'Benchmarks', href: '/benchmarks' },
    { label: 'Pricing', href: '/pricing' },
    { label: 'Docs', href: '/docs' },
    { label: 'Status', href: '/status' },
    { label: 'Console', href: '/console' },
  ];

  return (
    <header id="nav" className={`fixed top-0 left-0 right-0 z-50 ${scrolled ? 'scrolled' : ''}`}>
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 h-[60px] flex items-center justify-between gap-6">
        <a href="/" className="flex items-center gap-2 shrink-0" aria-label="mlopsde.me Home">
          <BrandMark size={24} />
          <span className="font-semibold text-[15px] tracking-[-0.02em] text-[#0F172A]">
            mlopsde.me
          </span>
        </a>

        <nav className="hidden lg:flex items-center gap-6" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = activePage === item.key;
            return (
              <a
                key={item.label}
                href={item.href}
                className={`text-[13.5px] transition-colors ${
                  active ? 'text-[#0F172A] font-semibold' : 'text-[#475569] hover:text-[#0F172A] font-normal'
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
                className="inline-flex items-center gap-2 rounded-[6px] bg-[#F8F9FA] border border-[#E2E8F0] px-2.5 h-8 text-[12px] text-[#0F172A] hover:border-[#CBD5E1] transition-colors"
                title={sessionUser.email || 'Workspace settings'}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#047857]" />
                <span className="font-medium max-w-[120px] truncate">{userLabel}</span>
                <span className="font-mono-tech text-[10px] font-medium text-[#1D4ED8]">{userTier}</span>
              </a>
              <a
                href="/dashboard"
                className="inline-flex items-center rounded-[6px] bg-[#0F172A] hover:bg-[#1E293B] text-white text-[13px] font-medium h-8 px-3 transition-colors"
                title={healthStatus === 'ok' ? 'Open Client Workspace' : 'Syncing'}
              >
                My Workspace
              </a>
              {isAdmin && (
                <a
                  href="/admin"
                  className="inline-flex items-center rounded-[6px] bg-white border border-[#BFDBFE] text-[#1D4ED8] text-[12px] font-mono-tech font-medium h-8 px-2.5 hover:bg-[#EFF6FF] transition-colors"
                >
                  Admin
                </a>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="text-[13px] text-[#475569] hover:text-[#0F172A] px-1.5 h-8 cursor-pointer"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <a
                href="/login"
                className="text-[13.5px] text-[#475569] hover:text-[#0F172A] transition-colors px-2 py-1"
              >
                Sign in
              </a>
              <a
                href="/dashboard"
                className="inline-flex items-center rounded-[6px] bg-[#0F172A] hover:bg-[#1E293B] text-white text-[13px] font-medium h-8 px-3.5 transition-colors"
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
          className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[6px] text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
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
          className="lg:hidden bg-white border-b border-[#E2E8F0] px-5 py-4 space-y-1 shadow-sm max-h-[calc(100dvh-60px)] overflow-y-auto"
        >
          {mobileNavItems.map((item) => (
            <a
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="flex items-center min-h-[44px] px-2 rounded-[6px] text-[14px] font-medium text-[#0F172A] hover:bg-[#F8F9FA]"
            >
              {item.label}
            </a>
          ))}
          {sessionUser ? (
            <div className="pt-3 space-y-2 border-t border-[#E2E8F0]">
              <div className="text-xs font-mono-tech text-[#475569]">
                Signed in: <strong className="text-[#0F172A]">{sessionUser.email || userLabel}</strong> ({userTier})
              </div>
              <div className="flex gap-2">
                <a href="/console" className="cta-ink flex-1 justify-center">My Workspace</a>
                {isAdmin && <a href="/admin" className="cta-secondary flex-1 justify-center">Admin</a>}
                <button type="button" onClick={onLogout} className="cta-secondary px-3 justify-center">Sign out</button>
              </div>
            </div>
          ) : (
            <div className="pt-3 flex gap-2 border-t border-[#E2E8F0]">
              <a href="/login" className="cta-secondary flex-1 justify-center">Sign in</a>
              <a href="/console" className="cta-ink flex-1 justify-center">Console</a>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
