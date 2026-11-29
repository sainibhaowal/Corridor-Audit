'use client';

import { ArrowUpRight, Download, FileText, LineChart } from 'lucide-react';
import { Section } from '@/web/components/visuals/Section';
import { SectionHeading } from '@/web/components/visuals/SectionHeading';
import { Panel, PanelLabel, StatusDot, Tag, type Tone } from '@/web/components/visuals/Panel';
import { Sparkline } from '@/web/components/visuals/Sparkline';
import { Reveal, Stagger, StaggerItem } from '@/web/components/motion/Reveal';
import { ViewportIcon } from '@/web/components/visuals/ViewportIcon';
import { ScrollBar } from '@/web/components/visuals/ScrollBar';

const metrics: Array<{
  label: string;
  value: string;
  delta: string;
  tone: Tone;
  points: number[];
  stroke: string;
}> = [
  {
    label: 'Corridors monitored',
    value: '147',
    delta: '+12',
    tone: 'accent',
    points: [4, 5, 5, 6, 6, 7, 8, 8, 9],
    stroke: 'var(--lp-accent)',
  },
  {
    label: 'Settlements analyzed',
    value: '2.4M',
    delta: '+23%',
    tone: 'cyan',
    points: [3, 4, 4, 5, 7, 6, 8, 9, 10],
    stroke: 'var(--lp-cyan)',
  },
  {
    label: 'FX leakage surfaced',
    value: '$847K',
    delta: '−15%',
    tone: 'violet',
    points: [9, 8, 8, 7, 7, 6, 6, 5, 5],
    stroke: 'var(--lp-violet)',
  },
  {
    label: 'OUR violations',
    value: '342',
    delta: '−22%',
    tone: 'amber',
    points: [8, 7, 8, 6, 6, 5, 5, 4, 4],
    stroke: 'var(--lp-amber)',
  },
  {
    label: 'Unexplained drift',
    value: '0¢',
    delta: 'invariant',
    tone: 'accent',
    points: [1, 1, 1, 1, 1, 1, 1, 1, 1],
    stroke: 'var(--lp-accent)',
  },
];

const corridors: Array<{
  pair: string;
  volume: string;
  spread: string;
  spreadPct: number;
  leakage: string;
  risk: 'Low' | 'Medium' | 'High';
  tone: 'accent' | 'cyan' | 'violet' | 'amber' | 'rose';
  points: number[];
}> = [
  {
    pair: 'USD → EUR',
    volume: '$1.24M',
    spread: '24.6 bps',
    spreadPct: 44,
    leakage: '$847K',
    risk: 'Low',
    tone: 'accent',
    points: [5, 6, 5, 7, 6, 8, 7, 8, 9],
  },
  {
    pair: 'EUR → GBP',
    volume: '$890K',
    spread: '18.2 bps',
    spreadPct: 32,
    leakage: '$412K',
    risk: 'Low',
    tone: 'cyan',
    points: [6, 5, 6, 6, 7, 6, 7, 8, 7],
  },
  {
    pair: 'GBP → USD',
    volume: '$612K',
    spread: '31.4 bps',
    spreadPct: 56,
    leakage: '$529K',
    risk: 'Medium',
    tone: 'amber',
    points: [4, 5, 6, 5, 7, 8, 7, 8, 8],
  },
  {
    pair: 'USD → INR',
    volume: '$480K',
    spread: '42.8 bps',
    spreadPct: 76,
    leakage: '$611K',
    risk: 'Medium',
    tone: 'amber',
    points: [4, 4, 5, 6, 6, 7, 8, 9, 9],
  },
  {
    pair: 'EUR → NGN',
    volume: '$355K',
    spread: '56.1 bps',
    spreadPct: 100,
    leakage: '$734K',
    risk: 'High',
    tone: 'rose',
    points: [3, 4, 5, 5, 6, 7, 8, 9, 10],
  },
  {
    pair: 'SGD → USD',
    volume: '$298K',
    spread: '12.7 bps',
    spreadPct: 22,
    leakage: '$188K',
    risk: 'Low',
    tone: 'accent',
    points: [6, 6.3, 6.1, 6.5, 6.4, 6.6, 6.5, 6.7, 6.6],
  },
];

const riskTone: Record<'Low' | 'Medium' | 'High', Tone> = {
  Low: 'accent',
  Medium: 'amber',
  High: 'rose',
};

const spreadWatch = [
  { pair: 'EUR → NGN', bps: '56.1', pct: 100, tone: 'rose' as const },
  { pair: 'USD → INR', bps: '42.8', pct: 76, tone: 'amber' as const },
  { pair: 'GBP → USD', bps: '31.4', pct: 56, tone: 'amber' as const },
  { pair: 'USD → EUR', bps: '24.6', pct: 44, tone: 'accent' as const },
  { pair: 'SGD → USD', bps: '12.7', pct: 22, tone: 'cyan' as const },
];

const barTone = {
  accent: 'bg-lp-accent',
  cyan: 'bg-lp-cyan',
  violet: 'bg-lp-violet',
  amber: 'bg-lp-amber',
  rose: 'bg-lp-rose',
};

export function CorridorSummary() {
  return (
    <Section id="analytics" labelledBy="corridor-title">
      <SectionHeading
        id="corridor-title"
        index="06"
        eyebrow="Corridor intelligence"
        meta="Demo telemetry / not production volume"
        title={
          <>
            See the corridor.
            <span className="text-lp-muted"> Not just the case.</span>
          </>
        }
        description="Spread, leakage and settlement velocity across every corridor in the workspace — with a drill-down into the exact transactions behind each number."
      />

      <Stagger className="grid grid-cols-2 gap-3 lg:grid-cols-5" delay={0.05}>
        {metrics.map((metric, index) => (
          <StaggerItem
            key={metric.label}
            className={index === metrics.length - 1 ? 'col-span-2 lg:col-span-1' : undefined}
          >
            <Panel className="h-full p-4">
              <div className="flex items-start justify-between gap-2">
                <PanelLabel>{metric.label}</PanelLabel>
                <Tag tone={metric.tone}>{metric.delta}</Tag>
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold tracking-[-0.03em] text-lp-ink">
                {metric.value}
              </div>
              <Sparkline points={metric.points} stroke={metric.stroke} className="mt-2" delay={index * 70} />
            </Panel>
          </StaggerItem>
        ))}
      </Stagger>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.35fr_.65fr]">
        <Reveal delay={0.08}>
          <Panel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lp-line px-4 py-3">
              <div>
                <PanelLabel>Corridor monitor / demo telemetry</PanelLabel>
                <div className="mt-1 text-[12px] text-lp-muted">Rolling 30-day sample</div>
              </div>
              <Tag tone="accent">
                <StatusDot pulse />
                Live sample
              </Tag>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-0 border-collapse text-left sm:min-w-[560px]">
                <thead>
                  <tr className="border-b border-lp-line">
                    {['Corridor', 'Volume', 'Spread', 'Leakage', 'Risk', '30d'].map((heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className={`px-3 py-2.5 font-mono text-[8px] font-medium uppercase tracking-[0.16em] text-lp-faint sm:px-4 ${
                          heading === 'Volume'
                            ? 'hidden sm:table-cell'
                            : heading === 'Leakage'
                              ? 'hidden md:table-cell'
                              : heading === '30d'
                                ? 'hidden sm:table-cell'
                                : ''
                        }`}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-lp-line">
                  {corridors.map((row, index) => (
                    <tr key={row.pair} className="transition-colors hover:bg-lp-hover">
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="font-mono text-[11px] font-medium text-lp-ink">{row.pair}</span>
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 font-mono text-[10px] text-lp-muted sm:table-cell">
                        {row.volume}
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <div className="flex items-center gap-2">
                          <span className="w-14 font-mono text-[9px] tabular-nums text-lp-soft">
                            {row.spread}
                          </span>
                          <div className="hidden h-1 w-12 overflow-hidden rounded-full bg-lp-line sm:block">
                            <ScrollBar value={row.spreadPct} className={`h-full rounded-full ${barTone[row.tone]}`} delay={index * 55} />
                          </div>
                        </div>
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 font-mono text-[10px] text-lp-soft md:table-cell">
                        {row.leakage}
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <Tag tone={riskTone[row.risk]}>{row.risk}</Tag>
                      </td>
                      <td className="hidden w-24 px-4 py-3 sm:table-cell">
                        <Sparkline points={row.points} stroke={`var(--lp-${row.tone})`} className="h-6" delay={index * 55} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-lp-line px-4 py-2.5 font-mono text-[8px] uppercase tracking-[0.14em] text-lp-faint">
              <span>6 of 147 corridors shown</span>
              <span className="inline-flex items-center gap-1.5">
                <LineChart className="h-3 w-3" aria-hidden="true" />
                FX spread in basis points
              </span>
            </div>
          </Panel>
        </Reveal>

        <div className="grid gap-4">
          <Reveal delay={0.12}>
            <Panel className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <PanelLabel>Spread watch</PanelLabel>
                  <h3 className="mt-2 text-lg font-semibold tracking-[-0.02em] text-lp-ink">
                    Where leakage hides
                  </h3>
                </div>
                <ViewportIcon><ArrowUpRight className="h-4 w-4 text-lp-faint" /></ViewportIcon>
              </div>
              <div className="mt-4 space-y-3">
                {spreadWatch.map((item, index) => (
                  <div key={item.pair}>
                    <div className="flex items-center justify-between gap-3 font-mono text-[9px]">
                      <span className="text-lp-muted">{item.pair}</span>
                      <span className="tabular-nums text-lp-soft">{item.bps} bps</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-lp-line">
                      <ScrollBar value={item.pct} className={`h-full rounded-full ${barTone[item.tone]}`} delay={index * 65} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-lp-line pt-3 font-mono text-[8px] uppercase tracking-[0.14em] text-lp-faint">
                <span>Policy threshold</span>
                <span className="text-lp-amber">50 bps</span>
              </div>
            </Panel>
          </Reveal>

          <Reveal delay={0.16}>
            <Panel className="p-5">
              <div className="flex items-center justify-between gap-3">
                <PanelLabel>Report export</PanelLabel>
                <ViewportIcon><Download className="h-4 w-4 text-lp-cyan" /></ViewportIcon>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-1.5">
                {[
                  { format: 'TXT', label: 'Narrative' },
                  { format: 'CSV', label: 'Formula-safe' },
                  { format: 'PDF', label: 'Proof appendix' },
                  { format: 'JSON', label: 'API-ready' },
                ].map((item) => (
                  <div
                    key={item.format}
                    className="rounded-lg border border-lp-line bg-lp-inset px-2.5 py-2"
                  >
                    <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-lp-soft">
                      <FileText className="h-3 w-3 text-lp-faint" aria-hidden="true" />
                      {item.format}
                    </div>
                    <div className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-lp-faint">
                      {item.label}
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.12em] text-lp-faint">
                Every export carries the Merkle proof appendix
              </p>
            </Panel>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}
