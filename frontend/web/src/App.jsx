import React, { useEffect, useState } from 'react';
import { fetchPublicPreview } from './lib/api';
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
import { BenchmarksPage } from './pages/BenchmarksPage';
import { IncidentsPage } from './pages/IncidentsPage';

export function App({ initialPage = 'landing' }) {
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    let active = true;
    fetchPublicPreview()
      .then((data) => {
        if (active) setPreview(data);
      })
      .catch(() => {
        // Real backend preview stays non-blocking on cold starts
      });
    return () => {
      active = false;
    };
  }, []);

  const healthStatus = preview?.health?.status || 'ok';

  return (
    <div className="min-h-screen flex flex-col bg-[#EAE8E3] text-[#111214]">
      <Navbar activePage={initialPage} healthStatus={healthStatus} />

      <div className="flex-1">
        {initialPage === 'compiler' && <MultiSiliconPreview standalone />}
        {initialPage === 'pricing' && <PricingAndWaitlistFrame preview={preview} standalone />}
        {initialPage === 'benchmarks' && <BenchmarksPage />}
        {initialPage === 'incidents' && <IncidentsPage preview={preview} />}
        {initialPage === 'landing' && (
          <main className="relative">
            <ScrollChapterRail />
            <HeroSection preview={preview} />
            <RealHardwareFleet />
            <MultiSiliconPreview />
            <WatchdogFrame preview={preview} />
            <CopilotActiveLearningFrame preview={preview} />
            <VerticalsAndBattlecard />
            <PricingAndWaitlistFrame preview={preview} />
          </main>
        )}
      </div>

      <Footer />
    </div>
  );
}
