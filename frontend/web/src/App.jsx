import React, { Suspense, lazy, startTransition, useEffect, useRef, useState } from 'react';
import { fetchAuthSession, fetchPublicPreview, logoutSession } from './lib/api';
import { useNightToDawn } from './lib/useNightToDawn';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineBanner, SkeletonRow, ToastProvider } from './components/uiFeedback';

const BelowFoldLanding = lazy(() =>
  import('./components/BelowFoldLanding').then((m) => ({ default: m.BelowFoldLanding }))
);
const MultiSiliconPreview = lazy(() =>
  import('./components/BelowFoldLanding').then((m) => ({ default: m.MultiSiliconPreview }))
);
const PricingAndWaitlistFrame = lazy(() =>
  import('./components/BelowFoldLanding').then((m) => ({ default: m.PricingAndWaitlistFrame }))
);
const Footer = lazy(() =>
  import('./components/BelowFoldLanding').then((m) => ({ default: m.Footer }))
);
const LiveWorkflowShowcase = lazy(() =>
  import('./components/BelowFoldLanding').then((m) => ({ default: m.LiveWorkflowShowcase }))
);
const BenchmarksPage = lazy(() =>
  import('./pages/BenchmarksPage').then((m) => ({ default: m.BenchmarksPage }))
);
const IncidentsPage = lazy(() =>
  import('./pages/IncidentsPage').then((m) => ({ default: m.IncidentsPage }))
);

function SectionSkeleton({ height = '240px' }) {
  return (
    <div className="max-w-[1360px] mx-auto px-5 md:px-10 py-14">
      <SkeletonRow height={height} />
    </div>
  );
}

export function App({ initialPage = 'landing' }) {
  const [preview, setPreview] = useState(null);
  const [sessionUser, setSessionUser] = useState(null);
  const [mountBelowFold, setMountBelowFold] = useState(false);
  const rootRef = useRef(null);

  useNightToDawn(rootRef);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      startTransition(() => setMountBelowFold(true));
    });
    let active = true;
    fetchPublicPreview()
      .then((data) => { if (active) startTransition(() => setPreview(data)); })
      .catch(() => {});
    fetchAuthSession()
      .then((u) => { if (active && u) startTransition(() => setSessionUser(u)); })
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
      <div ref={rootRef} className={`min-h-screen flex flex-col ${initialPage === 'landing' ? 'bg-[#0A0D12]' : 'bg-[#F6F7F9]'} text-[#0D0F12]`}>
        <OfflineBanner />
        <Navbar activePage={initialPage} healthStatus={healthStatus} sessionUser={sessionUser} onLogout={handleLogout} />

        <div className="flex-1">
          {initialPage === 'compiler' && (
            <ErrorBoundary name="Multi-Silicon Compiler">
              <Suspense fallback={<SectionSkeleton height="420px" />}>
                <MultiSiliconPreview standalone />
              </Suspense>
            </ErrorBoundary>
          )}
          {initialPage === 'pricing' && (
            <ErrorBoundary name="Pricing">
              <Suspense fallback={<SectionSkeleton height="460px" />}>
                <PricingAndWaitlistFrame preview={preview} sessionUser={sessionUser} standalone />
              </Suspense>
            </ErrorBoundary>
          )}
          {initialPage === 'benchmarks' && (
            <ErrorBoundary name="Benchmarks">
              <Suspense fallback={<SectionSkeleton height="460px" />}>
                <BenchmarksPage />
              </Suspense>
            </ErrorBoundary>
          )}
          {initialPage === 'incidents' && (
            <ErrorBoundary name="Incidents">
              <Suspense fallback={<SectionSkeleton height="420px" />}>
                <IncidentsPage preview={preview} />
              </Suspense>
            </ErrorBoundary>
          )}
          {initialPage === 'workflow' && (
            <ErrorBoundary name="Architecture & Workflow">
              <Suspense fallback={<SectionSkeleton height="520px" />}>
                <LiveWorkflowShowcase standalone />
              </Suspense>
            </ErrorBoundary>
          )}
          {initialPage === 'landing' && (
            <main>
              <ErrorBoundary name="Hero">
                <HeroSection sessionUser={sessionUser} />
              </ErrorBoundary>
              {mountBelowFold ? (
                <Suspense fallback={<div style={{ minHeight: '3200px' }} aria-hidden="true" />}>
                  <BelowFoldLanding preview={preview} sessionUser={sessionUser} />
                </Suspense>
              ) : (
                <div style={{ minHeight: '3200px' }} aria-hidden="true" />
              )}
            </main>
          )}
        </div>

        {initialPage !== 'landing' && (
          <Suspense fallback={<div style={{ minHeight: '220px' }} aria-hidden="true" />}>
            <Footer />
          </Suspense>
        )}
      </div>
    </ToastProvider>
  );
}
