import React from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { RealHardwareFleet } from './RealHardwareFleet';
import { PromoReelBand } from './PromoReelBand';
import { MultiSiliconPreview } from './MultiSiliconPreview';
import { WatchdogFrame } from './WatchdogFrame';
import { CopilotActiveLearningFrame } from './CopilotActiveLearningFrame';
import { VerticalsAndBattlecard } from './VerticalsAndBattlecard';
import { PricingAndWaitlistFrame } from './PricingAndWaitlistFrame';
import { LiveWorkflowShowcase } from './LiveWorkflowShowcase';
import { Footer } from './Footer';

export { MultiSiliconPreview, PricingAndWaitlistFrame, LiveWorkflowShowcase, Footer };

export function BelowFoldLanding({ preview, sessionUser }) {
  return (
    <>
      <ErrorBoundary name="Silicon Platforms" compact>
        <RealHardwareFleet />
      </ErrorBoundary>
      <ErrorBoundary name="Product Promo Reel" compact>
        <PromoReelBand />
      </ErrorBoundary>
      <ErrorBoundary name="Architecture Schematic" compact>
        <LiveWorkflowShowcase />
      </ErrorBoundary>
      <ErrorBoundary name="Compiler Matrix" compact>
        <MultiSiliconPreview />
      </ErrorBoundary>
      <ErrorBoundary name="Field Operations" compact>
        <VerticalsAndBattlecard />
      </ErrorBoundary>
      <ErrorBoundary name="Watchdog & Copilot" compact>
        <WatchdogFrame preview={preview} />
        <CopilotActiveLearningFrame preview={preview} />
      </ErrorBoundary>
      <ErrorBoundary name="Licensing" compact>
        <PricingAndWaitlistFrame preview={preview} sessionUser={sessionUser} />
      </ErrorBoundary>
      <Footer />
    </>
  );
}
