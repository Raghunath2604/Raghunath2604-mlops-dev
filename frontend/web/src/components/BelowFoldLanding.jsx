import React from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { RealHardwareFleet } from './RealHardwareFleet';
import { ScrollShaderInterlude } from './ScrollShaderInterlude';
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
      <ErrorBoundary name="Hardware Fleet Showcase" compact>
        <RealHardwareFleet />
      </ErrorBoundary>
      <ErrorBoundary name="Live Architecture & Working Flow" compact>
        <LiveWorkflowShowcase />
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
      <div className="relative z-10">
        <Footer />
      </div>
    </>
  );
}
