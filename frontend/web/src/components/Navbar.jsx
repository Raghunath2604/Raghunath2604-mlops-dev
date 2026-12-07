import React, { useEffect, useState } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import { Menu, X } from 'lucide-react';

export function Navbar({ activePage = 'landing', healthStatus = 'ok' }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems = [
    { label: 'Compiler', href: '/compiler.html', key: 'compiler' },
    { label: 'Benchmarks', href: '/benchmarks.html', key: 'benchmarks' },
    { label: 'Incidents', href: '/incidents.html', key: 'incidents' },
    { label: 'Pricing', href: '/pricing.html', key: 'pricing' },
    { label: 'Docs', href: '/docs.html', key: 'docs' },
  ];

  return (
    <header id="nav" className={`fixed top-0 left-0 right-0 z-50 ${scrolled ? 'scrolled' : ''}`}>
      <div className="max-w-[1320px] mx-auto px-5 md:px-10 h-16 flex items-center justify-between gap-6">
        {/* Left Calm Wordmark */}
        <a href="/" className="flex items-center gap-2.5 shrink-0" aria-label="mlopsde.me Home">
          <span className="w-6 h-6 rounded-[6px] bg-[#111214] grid grid-cols-2 gap-[2px] p-[5px]">
            <span className="rounded-[1px] bg-white" />
            <span className="rounded-[1px] bg-[#FF5A1F]" />
            <span className="rounded-[1px] bg-white/40" />
            <span className="rounded-[1px] bg-white" />
          </span>
          <span className="font-display font-bold text-[16.5px] tracking-tight text-[#111214]">
            mlopsde.me
          </span>
        </a>

        {/* Center Balanced Editorial Navigation */}
        <nav className="hidden lg:flex items-center gap-7">
          {navItems.map((item) => {
            const active = activePage === item.key;
            return (
              <a
                key={item.label}
                href={item.href}
                className={`text-[13.5px] font-medium transition-colors ${
                  active ? 'text-[#111214]' : 'text-[#52565F] hover:text-[#111214]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Right Clean Actions */}
        <div className="hidden lg:flex items-center gap-3">
          <a
            href="/login.html"
            className="text-[13.5px] font-medium text-[#4D515A] hover:text-[#111214] transition-colors px-2.5 py-1.5"
          >
            Sign in
          </a>
          <a
            href="/dashboard.html"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111214] hover:bg-[#27292E] text-white text-[13px] font-medium px-4 py-1.5 transition-colors"
            title={healthStatus === 'ok' ? 'Control plane online' : 'Syncing'}
          >
            Console
          </a>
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
      {activePage === 'landing' && (
        <motion.div
          style={{ scaleX }}
          className="h-[2px] w-full bg-[#FF5A1F] origin-left"
          aria-hidden="true"
        />
      )}
    </header>
  );
}
