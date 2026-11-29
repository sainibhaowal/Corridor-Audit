'use client';

import { useState } from 'react';
import {
  Check,
  Cpu,
  FileText,
  Landmark,
  LineChart,
  Lock,
  Radar,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import { Section } from '@/web/components/visuals/Section';
import { SectionHeading } from '@/web/components/visuals/SectionHeading';
import { Panel, PanelLabel, StatusDot, Tag } from '@/web/components/visuals/Panel';
import { AgentOrbit } from '@/web/components/visuals/AgentOrbit';
import { Reveal } from '@/web/components/motion/Reveal';
import { ViewportIcon } from '@/web/components/visuals/ViewportIcon';
import { cn } from '@/web/lib/utils';

const agents = [
  {
    code: 'TRM',
    name: 'Terms Agent',
    role: 'Contract & invoice integrity',
    tone: 'accent' as const,
    icon: FileText,
    description:
      'Validates line items, VAT, withholding tax, charge bearer and due dates against the source invoice and the governing contract.',
    tools: ['Invoice parser', 'Tax engine', 'Charge bearer', 'Contract matcher', 'Line-item verifier'],
    input: 'invoice.pdf · contract.json',
    output: 'terms.verified',
  },
  {
    code: 'FX',
    name: 'FX Agent',
    role: 'Rate & spread forensics',
    tone: 'cyan' as const,
    icon: LineChart,
    description:
      'Reconstructs mid-market versus applied rate, computes the spread in basis points and flags threshold breaches across the corridor.',
    tools: ['ECB rate feed', 'Spread engine', 'BPS converter', 'Tri-arb detector', 'Rate cache'],
    input: 'wire.json · ecb/EURUSD',
    output: 'fx.spread',
  },
  {
    code: 'WIR',
    name: 'Wire Agent',
    role: 'Settlement evidence',
    tone: 'violet' as const,
    icon: Landmark,
    description:
      'Matches MT103, CAMT.053, bank CSV and platform payouts to the invoice. Detects duplicates, short-pay and repair fees.',
    tools: ['MT103 parser', 'CAMT parser', 'Payout matcher', 'Duplicate detector', 'Fee validator'],
    input: 'wire.txt · statement.xml',
    output: 'wire.matched',
  },
  {
    code: 'ANM',
    name: 'Anomaly Agent',
    role: 'Outlier & risk scoring',
    tone: 'amber' as const,
    icon: Radar,
    description:
      'Scores amount, velocity, counterparty and corridor behavior against the case baseline, then escalates only real outliers.',
    tools: ['Statistical scorer', 'Velocity check', 'Risk model', 'Pattern matcher', 'Threshold engine'],
    input: 'case.baseline · wire.matched',
    output: 'anomaly.score',
  },
];

const leadAgent = {
  code: 'LEAD',
  name: 'Lead Auditor',
  role: 'Orchestration & final verdict',
  tone: 'rose' as const,
  icon: ShieldCheck,
  description:
    'Spawns the fleet, aggregates every evidence object, enforces human gates and issues the signed verdict. The only agent that can close a case.',
  tools: ['Mozaik runtime', 'Evidence graph', 'Gate manager', 'Verdict engine', 'Ed25519 signer'],
  input: 'all agent outputs',
  output: 'verdict.signed',
};

const allAgents = [...agents, leadAgent];

const llmDoes = [
  'Trace narrative generation',
  'Artifact documentation',
  'Terminal command suggestions',
  'Executive summaries',
  'Regulatory narrative mapping',
];

const llmNever = [
  'Validate agent output',
  'Decide financial math',
  'Rule on charge bearer',
  'Compute FX spread',
  'Issue the verdict',
  'Pass or fail a gate',
];

export function Agents() {
  const [active, setActive] = useState(0);
  const agent = allAgents[active] ?? agents[0];

  return (
    <Section id="agents" labelledBy="agents-title">
      <SectionHeading
        id="agents-title"
        index="03"
        eyebrow="The fleet"
        meta="4 specialists / 1 accountable lead"
        title={
          <>
            Four specialists.
            <span className="text-lp-muted"> One accountable lead.</span>
          </>
        }
        description="Select an agent to inspect its mandate, deterministic tools and evidence contract. Every specialist returns structured output — never an opinion."
      />

      <div className="grid items-center gap-10 lg:grid-cols-[.95fr_1.05fr] lg:gap-14">
        <Reveal>
          <AgentOrbit
            agents={agents.map((item) => {
              const Icon = item.icon;
              return {
                code: item.code,
                name: item.name,
                tone: item.tone,
                icon: <Icon className="h-5 w-5" aria-hidden="true" />,
              };
            })}
            active={active}
            onSelect={setActive}
          />
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            {allAgents.map((item, index) => (
              <button
                key={item.code}
                type="button"
                onClick={() => setActive(index)}
                aria-pressed={active === index}
                className={cn(
                  'rounded-full border px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors',
                  active === index
                    ? 'border-lp-accent-line bg-lp-accent-soft text-lp-accent'
                    : 'border-lp-line text-lp-faint hover:border-lp-line-strong hover:text-lp-muted'
                )}
              >
                {item.code}
              </button>
            ))}
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <Panel className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Tag tone={agent.tone}>{agent.code}</Tag>
                  <PanelLabel>{agent.role}</PanelLabel>
                </div>
                <h3 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-lp-ink">
                  {agent.name}
                </h3>
              </div>
              <Tag tone="accent">
                <StatusDot />
                Deterministic
              </Tag>
            </div>

            <p className="mt-4 text-[13px] leading-6 text-lp-muted">{agent.description}</p>

            <div className="mt-5">
              <PanelLabel>Tool contract</PanelLabel>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {agent.tools.map((tool) => (
                  <span
                    key={tool}
                    className="rounded-full border border-lp-line bg-lp-hover px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-lp-muted"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-lp-line bg-lp-inset p-3">
                <PanelLabel>Input</PanelLabel>
                <code className="mt-1.5 block truncate font-mono text-[10px] text-lp-soft">
                  {agent.input}
                </code>
              </div>
              <div className="rounded-lg border border-lp-accent-line bg-lp-accent-soft p-3">
                <PanelLabel className="text-lp-accent">Output</PanelLabel>
                <code className="mt-1.5 block truncate font-mono text-[10px] text-lp-accent">
                  {agent.output}
                </code>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 border-t border-lp-line pt-3 font-mono text-[9px] uppercase tracking-[0.12em] text-lp-faint">
              <Lock className="h-3.5 w-3.5 text-lp-accent" aria-hidden="true" />
              Evidence object signed on completion
            </div>
          </Panel>
        </Reveal>
      </div>

      <div className="mt-12 grid gap-4 lg:grid-cols-[1.4fr_.6fr]">
        <Reveal delay={0.05}>
          <Panel className="h-full p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <PanelLabel>LLM boundary</PanelLabel>
                <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-lp-ink">
                  Narrates. Never decides.
                </h3>
              </div>
              <ViewportIcon><Zap className="h-5 w-5 text-lp-violet" /></ViewportIcon>
            </div>
            <p className="mt-3 max-w-2xl text-[13px] leading-6 text-lp-muted">
              The model receives sealed agent outputs and turns them into human-readable traces,
              artifacts and summaries. It has no authority over a financial outcome.
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <h4 className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-lp-accent">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  What it does
                </h4>
                <ul className="mt-2.5 space-y-1.5">
                  {llmDoes.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[12px] text-lp-muted">
                      <Check className="mt-0.5 h-3 w-3 flex-none text-lp-accent" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-lp-rose">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  What it never does
                </h4>
                <ul className="mt-2.5 space-y-1.5">
                  {llmNever.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[12px] text-lp-muted">
                      <X className="mt-0.5 h-3 w-3 flex-none text-lp-rose" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Panel>
        </Reveal>

        <Reveal delay={0.12}>
          <Panel className="flex h-full flex-col p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <PanelLabel>Runtime</PanelLabel>
              <ViewportIcon><Cpu className="h-5 w-5 text-lp-cyan" /></ViewportIcon>
            </div>
            <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-lp-ink">
              Mozaik 6.0
            </h3>
            <ul className="mt-4 space-y-2.5">
              {[
                'Zero shared mutable state',
                'Deterministic tool execution',
                'Real-time SSE streaming',
                'Human-in-the-loop gates',
                'Retry with dead-letter replay',
                'Encrypted checkpoint resume',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 text-[12px] text-lp-muted">
                  <StatusDot className="mt-1.5" tone="cyan" />
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-auto grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-lp-line bg-lp-line pt-0">
              {[
                { label: 'Queue', value: '0' },
                { label: 'p95', value: '1.84s' },
                { label: 'Retries', value: '0' },
              ].map((stat) => (
                <div key={stat.label} className="bg-lp-inset px-2 py-2 text-center">
                  <div className="font-mono text-[11px] font-semibold text-lp-ink">{stat.value}</div>
                  <div className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-lp-faint">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </Reveal>
      </div>
    </Section>
  );
}
