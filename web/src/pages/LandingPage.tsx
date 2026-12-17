import {
  FeatureSection,
  LandingHero,
  LandingNav,
  LastCallToAction,
  OwnershipSection,
  PricingSection,
  QuestionSection,
  VideoSection,
} from '../features/landing';
import type { DockConfig } from '../shared/api/client';
import { useAddressedSection } from '../shared/lib/useAddressedSection';

export function LandingPage({
  config,
  configState,
  retryConfig,
}: {
  config: DockConfig;
  configState: 'loading' | 'ready' | 'error';
  retryConfig: () => void;
}) {
  useAddressedSection();

  return (
    <div className="landing">
      <LandingNav />
      <main>
        <LandingHero />
        <VideoSection />
        <FeatureSection aiAvailable={config.aiAvailable} />
        <OwnershipSection sourceUrl={config.sourceUrl} />
        <PricingSection config={config} configState={configState} onRetryConfig={retryConfig} />
        <QuestionSection selfHosted={config.selfHosted} />
        <LastCallToAction />
      </main>
    </div>
  );
}
