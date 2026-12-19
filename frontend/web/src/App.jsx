import React, { Suspense, lazy, startTransition, useEffect, useState } from 'react';
import { fetchAuthSession, fetchPublicPreview, logoutSession } from './lib/api';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { RealHardwareFleet } from './components/RealHardwareFleet';
import { ScrollShaderInterlude } from './components/ScrollShaderInterlude';
import { MultiSiliconPreview } from './components/MultiSiliconPreview';
import { WatchdogFrame } from './components/WatchdogFrame';
import { CopilotActiveLearningFrame } from './components/CopilotActiveLearningFrame';
import { VerticalsAndBattlecard } from './components/VerticalsAndBattlecard';
import { PricingAndWaitlistFrame } from './components/PricingAndWaitlistFrame';
import { ScrollChapterRail } from './components/ScrollChapterRail';
import { ScrollShaderStage } from './components/ScrollShaderStage';
import { initScrollite } from './lib/useScrollite';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineBanner, SkeletonRow, ToastProvider } from './components/uiFeedback';

// Route-level dynamic code-splitting for secondary pages (/benchmarks, /incidents)
const BenchmarksPage = lazy(() =>
  import('./pages/BenchmarksPage').then((m) => ({ default: m.BenchmarksPage }))
);
const IncidentsPage = lazy(() =>
  import('./pages/IncidentsPage').then((m) => ({ default: m.IncidentsPage }))
);

function SectionSkeleton({ height = '240px' }) {
  return (
    <div className="max-w-[1340px] mx-auto px-5 md:px-10 py-10">
      <SkeletonRow height={height} />
    </div>
  );
}

export function App({ initialPage = 'landing' }) {
  const [preview, setPreview] = useState(null);
  const [sessionUser, setSessionUser] = useState(null);
  const [mountBelowFold, setMountBelowFold] = useState(false);

  useEffect(() => {
    initScrollite();
    const rafId = window.requestAnimationFrame(() => {
      startTransition(() => setMountBelowFold(true));
    });
    let active = true;
    fetchPublicPreview()
      .then((data) => {
        if (active) startTransition(() => setPreview(data));
      })
      .catch(() => {
        // Real backend preview stays non-blocking on cold starts
      });
    fetchAuthSession()
      .then((u) => {
        if (active && u) startTransition(() => setSessionUser(u));
      })
      .catch(() => {});
    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (!mountBelowFold || initialPage !== 'landing' || !window.location.hash) return;
    const id = window.location.hash.slice(1);
    const target = id ? document.getElementById(id) : null;
    if (target) target.scrollIntoView({ behavior: 'auto' });
  }, [mountBelowFold, initialPage]);

  const handleLogout = async () => {
    await logoutSession();
    setSessionUser(null);
  };

  const healthStatus = preview?.health?.status || 'ok';

  return (
    <ToastProvider>
      <div className="min-h-screen flex flex-col bg-[#EAE8E3] text-[#111214] relative">
        <OfflineBanner />
        <ErrorBoundary name="Ambient shader stage" compact>
          <ScrollShaderStage />
        </ErrorBoundary>
        <Navbar
          activePage={initialPage}
          healthStatus={healthStatus}
          sessionUser={sessionUser}
          onLogout={handleLogout}
        />

        <div className="flex-1 relative z-10">
          {initialPage === 'compiler' && (
            <ErrorBoundary name="Multi-Silicon Auto-Compiler">
              <MultiSiliconPreview standalone />
            </ErrorBoundary>
          )}
          {initialPage === 'pricing' && (
            <ErrorBoundary name="Pricing & Pilot Request">
              <PricingAndWaitlistFrame preview={preview} sessionUser={sessionUser} standalone />
            </ErrorBoundary>
          )}
          {initialPage === 'benchmarks' && (
            <ErrorBoundary name="Benchmarks & ROI Estimator">
              <Suspense fallback={<SectionSkeleton height="460px" />}>
                <BenchmarksPage />
              </Suspense>
            </ErrorBoundary>
          )}
          {initialPage === 'incidents' && (
            <ErrorBoundary name="Incidents & Post-Mortems">
              <Suspense fallback={<SectionSkeleton height="420px" />}>
                <IncidentsPage preview={preview} />
              </Suspense>
            </ErrorBoundary>
          )}
          {initialPage === 'landing' && (
            <main className="relative">
              <ScrollChapterRail />
              <ErrorBoundary name="Hero Showcase">
                <HeroSection preview={preview} sessionUser={sessionUser} />
              </ErrorBoundary>
              {mountBelowFold ? (
                <>
                  <ErrorBoundary name="Hardware Fleet Showcase" compact>
                    <RealHardwareFleet />
                  </ErrorBoundary>
                  <ErrorBoundary name="Scroll Shader Interlude" compact>
                    <ScrollShaderInterlude />
                  </ErrorBoundary>
                  <ErrorBoundary name="Multi-Silicon Auto-Compiler" compact>
                    <MultiSiliconPreview />
                  </ErrorBoundary>
                  <ErrorBoundary name="Thermal & Drift Watchdog" compact>
                    <WatchdogFrame preview={preview} />
                  </ErrorBoundary>
                  <ErrorBoundary name="Fleet SQL Copilot" compact>
                    <CopilotActiveLearningFrame preview={preview} />
                  </ErrorBoundary>
                  <ErrorBoundary name="Verticals & Battlecard" compact>
                    <VerticalsAndBattlecard />
                  </ErrorBoundary>
                  <ErrorBoundary name="Pricing & Pilot Request" compact>
                    <PricingAndWaitlistFrame preview={preview} sessionUser={sessionUser} />
                  </ErrorBoundary>
                </>
              ) : (
                <div style={{ minHeight: '4200px' }} aria-hidden="true" />
              )}
            </main>
          )}
        </div>

        {(initialPage !== 'landing' || mountBelowFold) && (
          <div className="relative z-10">
            <Footer />
          </div>
        )}
      </div>
    </ToastProvider>
  );
}
