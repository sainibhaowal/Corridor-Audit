'use client';

import { Clock, Gauge, GitCommit, Landmark, Radar, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react';
import { Section } from '@/web/components/visuals/Section';
import { SectionHeading } from '@/web/components/visuals/SectionHeading';
import { Panel, PanelLabel, StatusDot, Tag, toneVars, type Tone } from '@/web/components/visuals/Panel';
import { Reveal } from '@/web/components/motion/Reveal';

const policy = [
  { label: 'Review gates', value: '3 active', icon: ShieldCheck, tone: 'text-lp-accent' },
  { label: 'FX spread threshold', value: '50 bps', icon: Gauge, tone: 'text-lp-cyan' },
  { label: 'Anomaly threshold', value: '3.0σ', icon: Radar, tone: 'text-lp-violet' },
  { label: 'Default charge bearer', value: 'SHA', icon: Landmark, tone: 'text-lp-amber' },
  { label: 'Evidence retention', value: '7 years', icon: Clock, tone: 'text-lp-rose' },
  { label: 'Workspace roles', value: '4 roles', icon: Users, tone: 'text-lp-accent' },
];

const models: Array<{
  provider: string;
  model: string;
  role: string;
  note: string;
  tone: Tone;
}> = [
  {
    provider: 'NVIDIA NIM',
    model: 'Nemotron 3.5 Super VL 120B',
    role: 'Default',
    note: 'Vision capable',
    tone: 'accent',
  },
  {
    provider: 'OpenAI',
    model: 'GPT-6.2 Sol',
    role: 'Default',
    note: 'Vision capable',
    tone: 'cyan',
  },
  {
    provider: 'Anthropic',
    model: 'Claude Sonnet 5.5',
    role: 'Default',
    note: 'Vision capable',
    tone: 'violet',
  },
  {
    provider: 'Ollama',
    model: 'Llama 4 Scout',
    role: 'Local',
    note: 'Vision · 109B MoE',
    tone: 'amber',
  },
];

const changes = [
  { label: 'FX threshold 40 → 50 bps', time: '2h ago', hash: '9c2f…41ab' },
  { label: 'Anomaly gate 2.5 → 3.0σ', time: '1d ago', hash: '71de…0c33' },
  { label: 'Added OpenAI fallback route', time: '3d ago', hash: '4a90…b7e2' },
];

const thresholds: Array<{ label: string; value: string; pct: number; tone: Tone }> = [
  { label: 'FX spread gate', value: '50 bps', pct: 50, tone: 'accent' },
  { label: 'Anomaly gate', value: '3.0σ', pct: 60, tone: 'violet' },
  { label: 'Short-pay tolerance', value: '0.5%', pct: 25, tone: 'amber' },
];

export function Settings() {
  return (
    <Section id="settings" labelledBy="settings-title">
      <SectionHeading
        id="settings-title"
        index="07"
        eyebrow="Control plane"
        meta="Policy / models / thresholds"
        title={
          <>
            The control plane.
            <span className="text-lp-muted"> Explicit, versioned, audited.</span>
          </>
        }
        description="Every threshold, gate and model route is a first-class setting. Change it and the mutation is signed into the audit log."
      />

      <Reveal>
        <Panel>
          <div className="grid lg:grid-cols-2">
            <div className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <PanelLabel>Workspace policy</PanelLabel>
                  <h3 className="mt-2 text-lg font-semibold tracking-[-0.02em] text-lp-ink">
                    Review & evidence
                  </h3>
                </div>
                <SlidersHorizontal className="h-5 w-5 text-lp-accent" aria-hidden="true" />
              </div>
              <div className="mt-4">
                {policy.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-3 border-b border-lp-line py-3 last:border-0"
                    >
                      <span className="flex items-center gap-2.5 text-[12px] text-lp-soft">
                        <Icon className={`h-3.5 w-3.5 ${item.tone}`} aria-hidden="true" />
                        {item.label}
                      </span>
                      <span className="font-mono text-[10px] text-lp-muted">{item.value}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 border-t border-lp-line pt-4">
                <div className="flex items-center justify-between">
                  <PanelLabel>Recent signed changes</PanelLabel>
                  <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-lp-faint">
                    audit log
                  </span>
                </div>
                <ul className="mt-2.5 space-y-2">
                  {changes.map((change) => (
                    <li key={change.label} className="flex items-center gap-2.5">
                      <GitCommit className="h-3 w-3 flex-none text-lp-accent" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-[11px] text-lp-muted">
                        {change.label}
                      </span>
                      <span className="font-mono text-[8px] text-lp-faint">{change.hash}</span>
                      <span className="w-9 text-right font-mono text-[8px] text-lp-faint">
                        {change.time}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="border-t border-lp-line p-5 sm:p-6 lg:border-l lg:border-t-0">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <PanelLabel>Model routing</PanelLabel>
                  <h3 className="mt-2 text-lg font-semibold tracking-[-0.02em] text-lp-ink">
                    One provider per run
                  </h3>
                </div>
                <Tag tone="accent">Provider defaults</Tag>
              </div>

              <div className="mt-4 space-y-2">
                {models.map((model) => (
                  <div
                    key={model.provider}
                    className="rounded-lg border border-lp-line bg-lp-inset p-3 transition-colors hover:border-lp-line-strong"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-mono text-[10px] font-medium text-lp-ink">
                        <StatusDot tone={model.tone} />
                        {model.provider}
                      </span>
                      <Tag tone={model.tone}>{model.role}</Tag>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-3">
                      <span className="text-[11px] text-lp-muted">{model.model}</span>
                      <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-lp-faint">
                        {model.note}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.14em] text-lp-faint">
                  <span>Monthly token budget</span>
                  <span className="text-lp-cyan">68%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-lp-line">
                  <div className="h-full w-[68%] rounded-full bg-lp-cyan" />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-lp-line px-5 py-3 font-mono text-[8px] uppercase tracking-[0.14em] text-lp-faint sm:px-6">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3 w-3 text-lp-accent" aria-hidden="true" />
              Every mutation is signed and appended to the audit log
            </span>
            <span>Policy version 0.3.0</span>
          </div>
        </Panel>
      </Reveal>

      <Reveal delay={0.1} className="mt-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {thresholds.map((threshold) => (
            <Panel key={threshold.label} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <PanelLabel>{threshold.label}</PanelLabel>
                <span className="font-mono text-[10px] text-lp-soft">{threshold.value}</span>
              </div>
              <div className="relative mt-5 h-1.5 rounded-full bg-lp-line">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${threshold.pct}%`, backgroundColor: toneVars[threshold.tone] }}
                />
                <span
                  className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-lp-solid"
                  style={{
                    left: `calc(${threshold.pct}% - 6px)`,
                    backgroundColor: toneVars[threshold.tone],
                  }}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2 flex justify-between font-mono text-[8px] uppercase tracking-[0.1em] text-lp-faint">
                <span>0</span>
                <span>100</span>
              </div>
            </Panel>
          ))}
        </div>
      </Reveal>
    </Section>
  );
}
