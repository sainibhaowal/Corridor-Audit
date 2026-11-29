'use client';

import { Footer, Header, ScrollProgressBar } from '@/web/components/layout';
import {
  Agents,
  CorridorSummary,
  Cta,
  Features,
  Hero,
  Pipeline,
  Providers,
  Security,
  Settings,
} from '@/web/components/sections';

const sections = [
  { id: 'hero', label: 'Overview', number: '00' },
  { id: 'features', label: 'Capabilities', number: '01' },
  { id: 'pipeline', label: 'Pipeline', number: '02' },
  { id: 'agents', label: 'Agents', number: '03' },
  { id: 'security', label: 'Security', number: '04' },
  { id: 'formats', label: 'Formats', number: '05' },
  { id: 'analytics', label: 'Analytics', number: '06' },
  { id: 'settings', label: 'Control', number: '07' },
  { id: 'cta', label: 'Run', number: '08' },
];

export default function LandingPage() {
  return (
    <div className="landing-root relative min-h-screen overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-lp-accent focus:px-4 focus:py-2 focus:font-mono focus:text-[12px] focus:font-semibold focus:text-lp-bg"
      >
        Skip to content
      </a>

      <ScrollProgressBar sections={sections} showPercentage />
      <Header />

      <main id="main-content">
        <Hero />
        <Features />
        <Pipeline />
        <Agents />
        <Security />
        <Providers />
        <CorridorSummary />
        <Settings />
        <Cta />
      </main>

      <Footer />
    </div>
  );
}
