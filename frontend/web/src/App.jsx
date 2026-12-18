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
    <div className="min-h-screen flex flex-col bg-[#EAE8E3] text-[#111214] relative">
      <ScrollShaderStage />
      <Navbar
        activePage={initialPage}
        healthStatus={healthStatus}
        sessionUser={sessionUser}
        onLogout={handleLogout}
      />

      <div className="flex-1 relative z-10">
        {initialPage === 'compiler' && <MultiSiliconPreview standalone />}
        {initialPage === 'pricing' && (
          <PricingAndWaitlistFrame preview={preview} sessionUser={sessionUser} standalone />
        )}
        {initialPage === 'benchmarks' && <BenchmarksPage />}
        {initialPage === 'incidents' && <IncidentsPage preview={preview} />}
        {initialPage === 'landing' && (
          <main className="relative">
            <ScrollChapterRail />
            <HeroSection preview={preview} sessionUser={sessionUser} />
            <RealHardwareFleet />
            <ScrollShaderInterlude />
            <MultiSiliconPreview />
            <WatchdogFrame preview={preview} />
            <CopilotActiveLearningFrame preview={preview} />
            <VerticalsAndBattlecard />
            <PricingAndWaitlistFrame preview={preview} sessionUser={sessionUser} />
          </main>
        )}
      </div>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
