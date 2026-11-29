'use client';

import { Activity, Binary, FileJson, Gauge, SlidersHorizontal, Terminal, Workflow } from 'lucide-react';
import { Section } from '@/web/components/visuals/Section';
import { SectionHeading } from '@/web/components/visuals/SectionHeading';
import { Panel, PanelLabel, StatusDot, Tag } from '@/web/components/visuals/Panel';
import { Stagger, StaggerItem } from '@/web/components/motion/Reveal';
import { ViewportIcon } from '@/web/components/visuals/ViewportIcon';

const ledgerRows = [
  { label: 'invoice.total', value: '420000¢', tone: 'text-lp-soft' },
  { label: 'platform.fee', value: '−1000¢', tone: 'text-lp-rose' },
  { label: 'fx.spread', value: '0¢', tone: 'text-lp-muted' },
  { label: 'settled', value: '419000¢', tone: 'text-lp-ink' },
  { label: 'unexplained', value: '0¢', tone: 'text-lp-accent' },
];

const gates = [
  { label: 'OUR violation', mode: 'Human', tone: 'rose' as const },
  { label: 'FX spread > 50 bps', mode: 'Human', tone: 'amber' as const },
  { label: 'Anomaly > 3.0σ', mode: 'Human', tone: 'violet' as const },
  { label: 'Auto-approve < 10 bps', mode: 'Auto', tone: 'accent' as const },
];

const heatRows = [
  { label: 'USD', values: [1, 2, 2, 3, 3, 2, 1] },
  { label: 'EUR', values: [2, 3, 4, 3, 2, 2, 1] },
  { label: 'GBP', values: [1, 2, 3, 4, 3, 2, 2] },
  { label: 'JPY', values: [0, 1, 2, 2, 3, 3, 2] },
];

const heatClasses = [
  'bg-lp-hover',
  'bg-lp-accent-soft',
  'bg-lp-accent-soft',
  'bg-lp-accent opacity-40',
  'bg-lp-accent opacity-80',
];

const formats = ['CSV', 'MT103', 'CAMT.053', 'PDF', 'JSON', 'XML', 'XLSX', 'API', 'SEPA', 'MT202', 'PAIN.001'];

export function Features() {
  return (
    <Section id="features" labelledBy="features-title">
      <SectionHeading
        id="features-title"
        index="01"
        eyebrow="Capability layer"
        meta="Deterministic by construction"
        title={
          <>
            Infrastructure&#8209;grade
            <br />
            audit, <span className="text-lp-muted">not a dashboard.</span>
          </>
        }
        description="Five deterministic layers turn messy payment evidence into a single, reviewable settlement truth — with the source still attached."
      />

      <Stagger className="grid gap-4 lg:grid-cols-12" delay={0.07}>
        <StaggerItem className="lg:col-span-7">
          <Panel className="flex h-full flex-col p-5 transition-colors hover:border-lp-line-strong sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <PanelLabel>01 / Deterministic core</PanelLabel>
                <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-lp-ink">
                  Every cent has a source.
                </h3>
              </div>
              <Tag tone="accent">Zero drift</Tag>
            </div>
            <p className="mt-3 max-w-lg text-[13px] leading-6 text-lp-muted">
              All financial math runs in minor units. No floats. No rounding drift. Every fee,
              spread and tax line reconciles back to a source field.
            </p>

            <div className="mt-5 overflow-hidden rounded-xl border border-lp-line bg-lp-inset">
              <div className="flex items-center justify-between border-b border-lp-line px-3.5 py-2">
                <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-lp-faint">
                  ledger.reconcile
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-lp-accent">
                  Balanced
                </span>
              </div>
              <div className="space-y-2 p-3.5 font-mono text-[11px]">
                {ledgerRows.map((row, index) => (
                  <div key={row.label}>
                    {index === 3 && <div className="mb-2 h-px bg-lp-line" />}
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-lp-faint">{row.label}</span>
                      <span className={`tabular-nums ${row.tone}`}>{row.value}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.14em] text-lp-faint">
              <span className="inline-flex items-center gap-1.5">
                <Binary className="h-3.5 w-3.5 text-lp-accent" aria-hidden="true" />
                integer cents
              </span>
              <span className="inline-flex items-center gap-1.5">
                <StatusDot tone="cyan" />
                tax conservation
              </span>
              <span className="inline-flex items-center gap-1.5">
                <StatusDot tone="violet" />
                bearer rules
              </span>
            </div>

            <div className="mt-auto border-t border-lp-line pt-3 font-mono text-[9px]">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate text-lp-faint">invoice.pdf · p.1 · line 3</span>
                <span className="flex-none text-lp-soft">€4,200.00</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-3">
                <span className="truncate text-lp-faint">wise-transfer.csv · row 12</span>
                <span className="flex-none text-lp-ink">€4,190.00</span>
              </div>
            </div>
          </Panel>
        </StaggerItem>

        <StaggerItem className="lg:col-span-5">
          <Panel className="h-full p-5 transition-colors hover:border-lp-line-strong sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <PanelLabel>02 / FX forensics</PanelLabel>
                <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-lp-ink">
                  Spread, measured in bps.
                </h3>
              </div>
              <ViewportIcon><Gauge className="h-5 w-5 text-lp-cyan" /></ViewportIcon>
            </div>
            <p className="mt-3 text-[13px] leading-6 text-lp-muted">
              Mid-market versus bank-applied rate, with a review gate before a spread can pass.
            </p>

            <svg viewBox="0 0 260 150" className="mt-2 w-full" aria-hidden="true">
              <path
                d="M30 130 A100 100 0 0 1 230 130"
                stroke="var(--lp-line)"
                strokeWidth="10"
                fill="none"
                strokeLinecap="round"
              />
              <path
                d="M30 130 A100 100 0 0 1 230 130"
                stroke="var(--lp-accent)"
                strokeWidth="10"
                fill="none"
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray="24 76"
              />
              {Array.from({ length: 11 }).map((_, index) => {
                const angle = Math.PI - (index / 10) * Math.PI;
                const x1 = 130 + Math.cos(angle) * 112;
                const y1 = 130 - Math.sin(angle) * 112;
                const x2 = 130 + Math.cos(angle) * 120;
                const y2 = 130 - Math.sin(angle) * 120;
                return (
                  <line
                    key={index}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="var(--lp-line-strong)"
                    strokeWidth="1"
                  />
                );
              })}
              <text
                x="130"
                y="102"
                textAnchor="middle"
                fill="var(--lp-ink)"
                fontFamily="var(--font-mono)"
                fontSize="30"
                fontWeight="600"
              >
                24.6
              </text>
              <text
                x="130"
                y="119"
                textAnchor="middle"
                fill="var(--lp-faint)"
                fontFamily="var(--font-mono)"
                fontSize="8"
                letterSpacing="2"
              >
                BASIS POINTS
              </text>
              <text
                x="28"
                y="147"
                fill="var(--lp-faint)"
                fontFamily="var(--font-mono)"
                fontSize="8"
                letterSpacing="1.4"
              >
                MID
              </text>
              <text
                x="232"
                y="147"
                textAnchor="end"
                fill="var(--lp-faint)"
                fontFamily="var(--font-mono)"
                fontSize="8"
                letterSpacing="1.4"
              >
                APPLIED
              </text>
            </svg>

            <div className="mt-1 flex items-center justify-between border-t border-lp-line pt-3 font-mono text-[9px] uppercase tracking-[0.12em]">
              <span className="text-lp-faint">Threshold 50 bps</span>
              <span className="inline-flex items-center gap-1.5 text-lp-accent">
                <StatusDot />
                Within policy
              </span>
            </div>
          </Panel>
        </StaggerItem>

        <StaggerItem className="lg:col-span-4">
          <Panel className="h-full p-5 transition-colors hover:border-lp-line-strong sm:p-6">
            <PanelLabel>03 / Agent fleet</PanelLabel>
            <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-lp-ink">
              4+1, in parallel.
            </h3>
            <p className="mt-3 text-[13px] leading-6 text-lp-muted">
              Four specialists, one accountable lead. No shared mutable state.
            </p>
            <div className="lp-hover-graphic relative mt-4 h-[142px] overflow-hidden rounded-xl border border-lp-line bg-lp-inset">
              <svg viewBox="0 0 240 142" className="h-full w-full" aria-hidden="true">
                <g stroke="var(--lp-line-strong)" strokeWidth="1">
                  <path d="M120 70L54 30M120 70L186 30M120 70L54 112M120 70L186 112" />
                </g>
                <circle cx="120" cy="70" r="22" fill="var(--lp-accent-soft)" stroke="var(--lp-accent-line)" />
                <text
                  x="120"
                  y="74"
                  textAnchor="middle"
                  fill="var(--lp-accent)"
                  fontFamily="var(--font-mono)"
                  fontSize="10"
                  fontWeight="600"
                >
                  4+1
                </text>
                {[
                  { x: 54, y: 30, label: 'TRM', color: 'var(--lp-accent)' },
                  { x: 186, y: 30, label: 'FX', color: 'var(--lp-cyan)' },
                  { x: 54, y: 112, label: 'WIR', color: 'var(--lp-violet)' },
                  { x: 186, y: 112, label: 'ANM', color: 'var(--lp-amber)' },
                ].map((node) => (
                  <g key={node.label}>
                    <circle cx={node.x} cy={node.y} r="7" fill="var(--lp-solid)" stroke={node.color} />
                    <circle cx={node.x} cy={node.y} r="2.5" fill={node.color} />
                    <text
                      x={node.x}
                      y={node.y + 20}
                      textAnchor="middle"
                      fill="var(--lp-faint)"
                      fontFamily="var(--font-mono)"
                      fontSize="8"
                      letterSpacing="1.4"
                    >
                      {node.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
            <div className="mt-3 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-lp-faint">
              <span>Mozaik runtime</span>
              <span className="inline-flex items-center gap-1.5 text-lp-accent">
                <StatusDot pulse />
                Online
              </span>
            </div>
          </Panel>
        </StaggerItem>

        <StaggerItem className="lg:col-span-4">
          <Panel className="h-full p-5 transition-colors hover:border-lp-line-strong sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <PanelLabel>04 / Ingestion</PanelLabel>
              <ViewportIcon><FileJson className="h-5 w-5 text-lp-violet" /></ViewportIcon>
            </div>
            <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-lp-ink">
              Eleven formats. One graph.
            </h3>
            <p className="mt-3 text-[13px] leading-6 text-lp-muted">
              Messy exports normalize without dropping the source reference.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-1.5">
              {formats.map((format, index) => (
                <span
                  key={format}
                  className={`rounded-md border border-lp-line bg-lp-inset px-2 py-1.5 font-mono text-[10px] text-lp-muted ${
                    index === formats.length - 1 ? 'col-span-2 text-center text-lp-faint' : ''
                  }`}
                >
                  {format}
                </span>
              ))}
            </div>
            <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-lp-faint">
              + OCR / vision fallback
            </p>
          </Panel>
        </StaggerItem>

        <StaggerItem className="lg:col-span-4">
          <Panel className="h-full p-5 transition-colors hover:border-lp-line-strong sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <PanelLabel>05 / Review gates</PanelLabel>
              <ViewportIcon><SlidersHorizontal className="h-5 w-5 text-lp-amber" /></ViewportIcon>
            </div>
            <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-lp-ink">
              Humans where it matters.
            </h3>
            <p className="mt-3 text-[13px] leading-6 text-lp-muted">
              Only the exceptions stop the run. Everything else is auto-reconciled.
            </p>
            <div className="mt-4 divide-y divide-lp-line rounded-xl border border-lp-line bg-lp-inset px-3">
              {gates.map((gate) => (
                <div key={gate.label} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="flex items-center gap-2 text-[11px] text-lp-soft">
                    <StatusDot tone={gate.tone} />
                    {gate.label}
                  </span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-lp-faint">
                    {gate.mode}
                  </span>
                </div>
              ))}
            </div>
          </Panel>
        </StaggerItem>

        <StaggerItem className="lg:col-span-7">
          <Panel className="h-full p-5 transition-colors hover:border-lp-line-strong sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <PanelLabel>06 / Operator surface</PanelLabel>
                <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-lp-ink">
                  A terminal that tells the truth.
                </h3>
              </div>
              <ViewportIcon><Terminal className="h-5 w-5 text-lp-accent" /></ViewportIcon>
            </div>
            <p className="mt-3 max-w-lg text-[13px] leading-6 text-lp-muted">
              Every run is reproducible from the CLI. Every artifact is hash-linked to the evidence
              that produced it.
            </p>
            <div className="mt-4 overflow-hidden rounded-xl border border-lp-line bg-lp-inset">
              <div className="flex items-center gap-1.5 border-b border-lp-line px-3.5 py-2.5">
                <span className="h-2 w-2 rounded-full bg-lp-rose" aria-hidden="true" />
                <span className="h-2 w-2 rounded-full bg-lp-amber" aria-hidden="true" />
                <span className="h-2 w-2 rounded-full bg-lp-accent" aria-hidden="true" />
                <span className="ml-2 font-mono text-[9px] text-lp-faint">
                  corridor-audit — zsh
                </span>
              </div>
              <div className="space-y-1.5 p-4 font-mono text-[11px] leading-5">
                <p className="text-lp-soft">
                  <span className="text-lp-accent">$</span> corridor-audit case-2026-001.json
                </p>
                <p className="text-lp-muted">→ parsed 2 sources · sha256 verified</p>
                <p className="text-lp-muted">→ dispatched 4 agents · 1.84s wall clock</p>
                <p className="text-lp-cyan">→ verdict RECONCILED · 0¢ drift</p>
                <p className="text-lp-muted">→ proof ed25519:8f3a…c21d</p>
                <p className="text-lp-soft">
                  <span className="text-lp-accent">$</span>{' '}
                  <span className="inline-block h-3 w-1.5 animate-lp-blink bg-lp-accent align-middle motion-reduce:animate-none" />
                </p>
              </div>
            </div>
          </Panel>
        </StaggerItem>

        <StaggerItem className="lg:col-span-5">
          <Panel className="h-full p-5 transition-colors hover:border-lp-line-strong sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <PanelLabel>07 / Corridor telemetry</PanelLabel>
                <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-lp-ink">
                  See the corridor, not just the case.
                </h3>
              </div>
              <ViewportIcon><Activity className="h-5 w-5 text-lp-cyan" /></ViewportIcon>
            </div>
            <div className="lp-hover-graphic mt-4 rounded-xl border border-lp-line bg-lp-inset p-3">
              <div className="mb-2 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.14em] text-lp-faint">
                <span>Leakage heat</span>
                <span>W1 — W7</span>
              </div>
              <div className="space-y-1.5">
                {heatRows.map((row) => (
                  <div key={row.label} className="flex items-center gap-2">
                    <span className="w-7 font-mono text-[8px] text-lp-faint">{row.label}</span>
                    <div className="grid flex-1 grid-cols-7 gap-1">
                      {row.values.map((value, index) => (
                        <span
                          key={`${row.label}-${index}`}
                          className={`h-4 rounded-[3px] ${heatClasses[value]}`}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-lp-line pt-2 font-mono text-[8px] uppercase tracking-[0.12em] text-lp-faint">
                <span>Low</span>
                <div className="flex gap-1">
                  {heatClasses.map((className, index) => (
                    <span key={index} className={`h-2 w-2 rounded-[2px] ${className}`} />
                  ))}
                </div>
                <span>High</span>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.12em]">
              <span className="text-lp-faint">147 corridors tracked</span>
              <span className="inline-flex items-center gap-1.5 text-lp-cyan">
                <Workflow className="h-3 w-3" aria-hidden="true" />
                Live
              </span>
            </div>
          </Panel>
        </StaggerItem>
      </Stagger>
    </Section>
  );
}
