import React from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { PromoReelBand } from './PromoReelBand';
import { ExplodedHardwareStage } from './ExplodedHardwareStage';
import { RealHardwareFleet } from './RealHardwareFleet';
import { EnterprisePillarsBand } from './EnterprisePillarsBand';
import { MultiSiliconPreview } from './MultiSiliconPreview';
import { VerticalsAndBattlecard } from './VerticalsAndBattlecard';
import { BrandFormationBand } from './BrandFormationBand';
import { PricingAndWaitlistFrame } from './PricingAndWaitlistFrame';
import { LiveWorkflowShowcase } from './LiveWorkflowShowcase';
import { Footer } from './Footer';

export { MultiSiliconPreview, PricingAndWaitlistFrame, LiveWorkflowShowcase, Footer };

export function BelowFoldLanding({ preview, sessionUser }) {
  return (
    <>
      <ErrorBoundary name="Lifecycle Video Stage" compact>
        <PromoReelBand />
      </ErrorBoundary>
      <ErrorBoundary name="Interactive 3D Hardware Stack" compact>
        <ExplodedHardwareStage />
      </ErrorBoundary>
      <ErrorBoundary name="Full Stack Solutions & Silicon" compact>
        <RealHardwareFleet />
      </ErrorBoundary>
      <ErrorBoundary name="Four-Pillar Platform Capabilities" compact>
        <EnterprisePillarsBand />
      </ErrorBoundary>
      <ErrorBoundary name="Industries & Platform Comparison" compact>
        <VerticalsAndBattlecard />
      </ErrorBoundary>
      <ErrorBoundary name="Compiler Matrix" compact>
        <MultiSiliconPreview />
      </ErrorBoundary>
      <ErrorBoundary name="Licensing & Pilot Contact" compact>
        <PricingAndWaitlistFrame preview={preview} sessionUser={sessionUser} />
      </ErrorBoundary>
      <ErrorBoundary name="Brand Formation" compact>
        <BrandFormationBand />
      </ErrorBoundary>
      <Footer />
    </>
  );
}
