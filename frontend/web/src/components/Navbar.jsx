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
    { label: 'PRODUCT', href: '/#watchdog', key: 'landing' },
    { label: 'COMPILER', href: '/compiler.html', key: 'compiler' },
    { label: 'BENCHMARKS', href: '/benchmarks.html', key: 'benchmarks' },
    { label: 'INCIDENTS', href: '/incidents.html', key: 'incidents' },
    { label: 'PRICING', href: '/pricing.html', key: 'pricing' },
    { label: 'DOCS', href: '/docs.html', key: 'docs' },
  ];

  return (
    <header id="nav" className={`fixed top-0 left-0 right-0 z-50 ${scrolled ? 'scrolled' : ''}`}>
      <div className="max-w-[1340px] mx-auto px-5 md:px-10 h-16 flex items-center justify-between gap-6">
        {/* Left Uppercase Tracked Links (Sworo-inspired clarity) */}
        <nav className="hidden lg:flex items-center gap-6">
          {navItems.slice(0, 4).map((item) => {
            const active = activePage === item.key;
            return (
              <a
                key={item.label}
                href={item.href}
                className={`font-mono-tech text-[11px] tracking-[0.09em] transition-colors ${
                  active ? 'text-[#111214] font-bold' : 'text-[#52565F] hover:text-[#111214]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Center Minimal Wordmark */}
        <a href="/" className="flex items-center gap-2.5 shrink-0" aria-label="mlopsde.me Home">
          <span className="w-6 h-6 rounded-[6px] bg-[#111214] grid grid-cols-2 gap-[2px] p-[5px]">
            <span className="rounded-[1px] bg-white" />
            <span className="rounded-[1px] bg-[#FF5A1F]" />
            <span className="rounded-[1px] bg-white/40" />
            <span className="rounded-[1px] bg-white" />
          </span>
          <span className="font-display font-bold text-[17px] tracking-tight text-[#111214]">
            mlopsde.me
          </span>
          <span
            className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-[#15803D]"
            title={healthStatus === 'ok' ? 'Control plane online' : 'Syncing'}
          />
        </a>

        {/* Right Actions */}
        <div className="hidden lg:flex items-center gap-6">
          {navItems.slice(4).map((item) => {
            const active = activePage === item.key;
            return (
              <a
                key={item.label}
                href={item.href}
                className={`font-mono-tech text-[11px] tracking-[0.09em] transition-colors ${
                  active ? 'text-[#111214] font-bold' : 'text-[#52565F] hover:text-[#111214]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
          <div className="flex items-center gap-2.5 pl-2">
            <a
              href="/login.html"
              className="font-display text-[13px] font-medium text-[#111214] hover:text-[#FF5A1F] transition-colors px-2 py-1.5"
            >
              Sign in
            </a>
            <a href="/dashboard.html" className="cta-ink !py-2 !px-4 !text-[12px]">
              Console <span className="font-mono-tech text-[11px] opacity-75">&gt;&gt;</span>
            </a>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="lg:hidden p-2 rounded-lg text-[#111214] hover:bg-black/5"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-[#EAE8E3] border-b border-[rgba(17,18,20,0.1)] px-5 py-4 space-y-2 shadow-lg">
          {navItems.map((item) => (
            <a
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block py-2 font-mono-tech text-xs tracking-wider text-[#111214]"
            >
              {item.label}
            </a>
          ))}
          <div className="pt-2 flex gap-2">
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
