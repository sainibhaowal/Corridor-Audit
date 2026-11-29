'use client';

import type { CSSProperties } from 'react';
import { BadgeCheck, Cpu, Database, FileText, ShieldCheck, Zap } from 'lucide-react';
import { Section } from '@/web/components/visuals/Section';
import { SectionHeading } from '@/web/components/visuals/SectionHeading';
import { Panel, PanelLabel, StatusDot, Tag } from '@/web/components/visuals/Panel';
import { Reveal, Stagger, StaggerItem } from '@/web/components/motion/Reveal';
import { ViewportIcon } from '@/web/components/visuals/ViewportIcon';
import { useScrollVisibility } from '@/web/lib/useScrollVisibility';

const stages = [
  {
    number: '01',
    title: 'Intake',
    description: 'Upload, webhook, SFTP or API. SHA-256 dedupe, malware scan, encrypted at rest.',
    tags: ['AES-256', 'ClamAV'],
    icon: Database,
  },
  {
    number: '02',
    title: 'Parse',
    description: 'Format-specific extractors preserve field-level source references.',
    tags: ['11 parsers', 'OCR'],
    icon: FileText,
  },
  {
    number: '03',
    title: 'Normalize',
    description: 'Minor units, IBAN/BIC checks, charge bearer and tax validation.',
    tags: ['ISO 13616', 'Tax'],
    icon: ShieldCheck,
  },
  {
    number: '04',
    title: 'Dispatch',
    description: 'Mozaik spawns the four specialists concurrently with deterministic tools.',
    tags: ['Parallel', 'SSE'],
    icon: Cpu,
  },
  {
    number: '05',
    title: 'Synthesize',
    description: 'The LLM narrates evidence and artifacts. It does not decide.',
    tags: ['Narrative', 'Artifacts'],
    icon: Zap,
  },
  {
    number: '06',
    title: 'Verdict',
    description: 'Lead Auditor reconciles, applies gates, signs the proof chain and exports.',
    tags: ['Ed25519', 'Export'],
    icon: BadgeCheck,
  },
];

const timeline = [
  { agent: 'Terms', start: 0, width: 22, duration: '0.42s', tone: 'accent' as const },
  { agent: 'FX', start: 2, width: 15, duration: '0.31s', tone: 'cyan' as const },
  { agent: 'Wire', start: 4, width: 28, duration: '0.58s', tone: 'violet' as const },
  { agent: 'Anomaly', start: 6, width: 17, duration: '0.35s', tone: 'amber' as const },
  { agent: 'Lead', start: 34, width: 64, duration: '1.22s', tone: 'rose' as const },
];

const barTones = {
  accent: 'border-lp-accent-line bg-lp-accent-soft',
  cyan: 'border-lp-cyan-line bg-lp-cyan-soft',
  violet: 'border-lp-violet-line bg-lp-violet-soft',
  amber: 'border-lp-amber-line bg-lp-amber-soft',
  rose: 'border-lp-rose-line bg-lp-rose-soft',
};

const dotTones = {
  accent: 'bg-lp-accent',
  cyan: 'bg-lp-cyan',
  violet: 'bg-lp-violet',
  amber: 'bg-lp-amber',
  rose: 'bg-lp-rose',
};

export function Pipeline() {
  const { ref: timelineRef, isVisible: timelineVisible, isReady: timelineReady } =
    useScrollVisibility<HTMLDivElement>();

  return (
    <Section id="pipeline" labelledBy="pipeline-title">
      <SectionHeading
        id="pipeline-title"
        index="02"
        eyebrow="Audit pipeline"
        meta="Six stages / one evidence chain"
        title={
          <>
            From raw file to signed verdict.
            <span className="text-lp-muted"> Nothing lost in between.</span>
          </>
        }
        description="Six deterministic stages. Four parallel agents. One evidence chain that keeps every field tied to the source that produced it."
      />

      <div className="relative">
        <div
          className="absolute left-0 right-0 top-7 hidden border-t border-dashed border-lp-line-strong lg:block"
          aria-hidden="true"
        />
        <Stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-6 lg:gap-4" delay={0.06}>
          {stages.map((stage) => {
            const Icon = stage.icon;
            return (
              <StaggerItem key={stage.number}>
                <div className="relative">
                  <div className="mb-4 flex items-center gap-3">
                    <span className="relative z-10 flex h-14 w-14 items-center justify-center rounded-xl border border-lp-line bg-lp-solid text-lp-accent">
                      <ViewportIcon><Icon className="h-5 w-5" /></ViewportIcon>
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.16em] text-lp-faint">
                      {stage.number}
                    </span>
                  </div>
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-lp-ink">
                    {stage.title}
                  </h3>
                  <p className="mt-2 text-[12px] leading-5 text-lp-muted">{stage.description}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {stage.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-lp-line px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-lp-faint"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>

      <Reveal delay={0.15} className="mt-14">
        <Panel className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <PanelLabel>Parallel execution / CASE-2026-002</PanelLabel>
              <h3 className="mt-2 text-lg font-semibold tracking-[-0.02em] text-lp-ink">
                Four agents. One wall clock.
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <Tag tone="accent">
                <StatusDot />
                1.84s total
              </Tag>
              <Tag>Human gate cleared</Tag>
            </div>
          </div>

          <div
            ref={timelineRef}
            className="lp-hover-graphic lp-timeline-graphic mt-6 space-y-3"
            data-scroll-visible={timelineVisible}
            data-scroll-ready={timelineReady}
          >
            {timeline.map((row, index) => (
              <div key={row.agent} className="grid grid-cols-[64px_1fr_48px] items-center gap-3 sm:grid-cols-[80px_1fr_56px]">
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-lp-faint">
                  {row.agent}
                </span>
                <div className="relative h-7 overflow-hidden rounded-md border border-lp-line bg-lp-inset">
                  <div className="absolute inset-0 bg-lp-grid bg-[size:32px_32px] opacity-40" aria-hidden="true" />
                  <div
                    data-tone={row.tone}
                    className={`pipeline-timeline-bar absolute inset-y-1 rounded border ${barTones[row.tone]}`}
                    style={{
                      left: `${row.start}%`,
                      width: `${timelineReady && !timelineVisible ? 0 : row.width}%`,
                      '--lp-bar-target': `${row.width}%`,
                      '--lp-bar-delay': `${index * 85}ms`,
                    } as CSSProperties}
                  >
                    <span
                      data-tone={row.tone}
                      className={`pipeline-timeline-marker absolute left-2 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full ${dotTones[row.tone]}`}
                      aria-hidden="true"
                    />
                  </div>
                </div>
                <span className="text-right font-mono text-[9px] tabular-nums text-lp-muted">
                  {row.duration}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-lp-line pt-3 font-mono text-[8px] uppercase tracking-[0.14em] text-lp-faint">
            <span>0.0s</span>
            <span>Deterministic tools execute in parallel</span>
            <span>1.84s</span>
          </div>
        </Panel>
      </Reveal>
    </Section>
  );
}
