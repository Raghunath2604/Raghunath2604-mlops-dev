import React, { useEffect, useState } from 'react';
import { fetchAuthSession, fetchPublicPreview, logoutSession } from './lib/api';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { RealHardwareFleet } from './components/RealHardwareFleet';
import { MultiSiliconPreview } from './components/MultiSiliconPreview';
import { WatchdogFrame } from './components/WatchdogFrame';
import { CopilotActiveLearningFrame } from './components/CopilotActiveLearningFrame';
import { VerticalsAndBattlecard } from './components/VerticalsAndBattlecard';
import { PricingAndWaitlistFrame } from './components/PricingAndWaitlistFrame';
import { ScrollChapterRail } from './components/ScrollChapterRail';
import { ScrollShaderStage } from './components/ScrollShaderStage';
import { ScrollShaderInterlude } from './components/ScrollShaderInterlude';
import { initScrollite } from './lib/useScrollite';
import { BenchmarksPage } from './pages/BenchmarksPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineBanner, ToastProvider } from './components/uiFeedback';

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
              <BenchmarksPage />
            </ErrorBoundary>
          )}
          {initialPage === 'incidents' && (
            <ErrorBoundary name="Incidents & Post-Mortems">
              <IncidentsPage preview={preview} />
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
