import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

export function Navbar({ activePage = 'landing', healthStatus = 'ok' }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems = [
    { label: 'Product', href: '/#watchdog', key: 'landing' },
    { label: 'Compiler', href: '/compiler.html', key: 'compiler' },
    { label: 'Benchmarks', href: '/benchmarks.html', key: 'benchmarks' },
    { label: 'Incidents', href: '/incidents.html', key: 'incidents' },
    { label: 'Pricing', href: '/pricing.html', key: 'pricing' },
    { label: 'Docs', href: '/docs.html', key: 'docs' },
  ];

  return (
    <header
      id="nav"
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled ? 'scrolled py-2.5 px-4 md:px-8' : 'py-4 px-4 md:px-8'
      }`}
    >
      <div className="nav-shell max-w-[1260px] mx-auto rounded-full border border-[rgba(17,18,20,0.09)] bg-[rgba(250,249,246,0.78)] backdrop-blur-md px-3.5 py-2 flex items-center justify-between gap-4">
        <div className="hidden lg:flex items-center gap-1">
          {navItems.slice(0, 4).map((item) => {
            const active = activePage === item.key;
            return (
              <a
                key={item.label}
                href={item.href}
                className={`px-3 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#111214] text-white'
                    : 'text-[#4D515A] hover:text-[#111214] hover:bg-[#EAE8E1]/70'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </div>

        <a
          href="/"
          className="flex items-center gap-2.5 px-2.5 py-1 rounded-full hover:bg-[#EAE8E1]/50 transition-colors"
          aria-label="mlopsde.me Home"
        >
          <span className="w-7 h-7 rounded-lg bg-[#111214] grid grid-cols-2 gap-[3px] p-[6px] shrink-0">
            <span className="rounded-[1px] bg-white" />
            <span className="rounded-[1px] bg-[#FF5A1F]" />
            <span className="rounded-[1px] bg-white/40" />
            <span className="rounded-[1px] bg-white" />
          </span>
          <span className="font-display font-bold text-[15px] tracking-tight text-[#111214]">
            mlopsde.me
          </span>
          <span
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#DFF3E4] text-[#135D33] font-mono-tech text-[10px] font-semibold"
            title="Live backend control-plane health"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#15803D] animate-pulse" />
            {healthStatus === 'ok' ? 'LIVE v1.0' : 'SYNC'}
          </span>
        </a>

        <div className="hidden lg:flex items-center gap-2">
          {navItems.slice(4).map((item) => {
            const active = activePage === item.key;
            return (
              <a
                key={item.label}
                href={item.href}
                className={`px-3 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#111214] text-white'
                    : 'text-[#4D515A] hover:text-[#111214] hover:bg-[#EAE8E1]/70'
                }`}
              >
                {item.label}
              </a>
            );
          })}
          <a
            href="/login.html"
            className="px-3.5 py-1.5 rounded-full text-[13px] font-semibold text-[#111214] border border-[rgba(17,18,20,0.14)] hover:bg-[#EAE8E1] transition-colors"
          >
            Sign in
          </a>
          <a href="/dashboard.html" className="cta-ink !py-1.5 !px-4 !text-[13px]">
            Console <span className="font-mono-tech text-[11px] opacity-80">&gt;&gt;</span>
          </a>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="lg:hidden p-2 rounded-full border border-[rgba(17,18,20,0.12)] text-[#111214]"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden mt-2 max-w-[1260px] mx-auto rounded-2xl border border-[rgba(17,18,20,0.12)] bg-[#FAF9F6] p-4 shadow-xl flex flex-col gap-2">
          {navItems.map((item) => (
            <a
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-lg text-sm font-medium text-[#111214] hover:bg-[#EAE8E1]"
            >
              {item.label}
            </a>
          ))}
          <div className="h-px bg-[rgba(17,18,20,0.08)] my-1" />
          <div className="flex gap-2">
            <a href="/login.html" className="cta-ash flex-1 justify-center">
              Sign in
            </a>
            <a href="/dashboard.html" className="cta-ink flex-1 justify-center">
              Console &gt;&gt;
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
