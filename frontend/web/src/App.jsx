import React, { Suspense, lazy, useEffect, useState } from 'react';
import { fetchAuthSession, fetchPublicPreview, logoutSession } from './lib/api';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { RealHardwareFleet } from './components/RealHardwareFleet';
import { WatchdogFrame } from './components/WatchdogFrame';
import { CopilotActiveLearningFrame } from './components/CopilotActiveLearningFrame';
import { VerticalsAndBattlecard } from './components/VerticalsAndBattlecard';
import { PricingAndWaitlistFrame } from './components/PricingAndWaitlistFrame';
import { ScrollChapterRail } from './components/ScrollChapterRail';
import { ScrollShaderStage } from './components/ScrollShaderStage';
import { initScrollite } from './lib/useScrollite';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineBanner, SkeletonRow, ToastProvider } from './components/uiFeedback';

// Dynamic code-splitting for heavy secondary routes & below-the-fold shader/compiler modules
const MultiSiliconPreview = lazy(() =>
  import('./components/MultiSiliconPreview').then((m) => ({ default: m.MultiSiliconPreview }))
);
const ScrollShaderInterlude = lazy(() =>
  import('./components/ScrollShaderInterlude').then((m) => ({ default: m.ScrollShaderInterlude }))
);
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

  useEffect(() => {
    initScrollite();
    let active = true;
    fetchPublicPreview()
      .then((data) => {
        if (active) setPreview(data);
      })
      .catch(() => {
        // Real backend preview stays non-blocking on cold starts
      });
    fetchAuthSession()
      .then((u) => {
        if (active && u) setSessionUser(u);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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
              <Suspense fallback={<SectionSkeleton height="420px" />}>
                <MultiSiliconPreview standalone />
              </Suspense>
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
              <ErrorBoundary name="Hardware Fleet Showcase" compact>
                <RealHardwareFleet />
              </ErrorBoundary>
              <ErrorBoundary name="Scroll Shader Interlude" compact>
                <Suspense fallback={<div className="h-[88px] bg-[#0B0C0F]" aria-hidden="true" />}>
                  <ScrollShaderInterlude />
                </Suspense>
              </ErrorBoundary>
              <ErrorBoundary name="Multi-Silicon Auto-Compiler" compact>
                <Suspense fallback={<SectionSkeleton height="360px" />}>
                  <MultiSiliconPreview />
                </Suspense>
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
            </main>
          )}
        </div>

        <div className="relative z-10">
          <Footer />
        </div>
      </div>
    </ToastProvider>
  );
}
