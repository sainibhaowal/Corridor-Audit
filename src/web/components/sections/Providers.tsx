'use client';

import { ArrowRight, Braces, Database, FileSpreadsheet, FileText, Globe2, Landmark, Layers, Webhook } from 'lucide-react';
import { Section } from '@/web/components/visuals/Section';
import { SectionHeading } from '@/web/components/visuals/SectionHeading';
import { Panel, PanelLabel, StatusDot, Tag } from '@/web/components/visuals/Panel';
import { Reveal, Stagger, StaggerItem } from '@/web/components/motion/Reveal';

const formats = [
  {
    ext: 'CSV',
    label: 'Bank & platform exports',
    tags: ['Wise', 'Stripe', 'PayPal'],
    icon: FileSpreadsheet,
    tone: 'accent' as const,
  },
  {
    ext: 'JSON',
    label: 'API payloads & webhooks',
    tags: ['REST', 'Webhook'],
    icon: Braces,
    tone: 'cyan' as const,
  },
  {
    ext: 'MT103',
    label: 'SWIFT customer transfer',
    tags: ['SWIFT', 'ISO 15022'],
    icon: Landmark,
    tone: 'violet' as const,
  },
  {
    ext: 'MT202',
    label: 'Bank-to-bank cover',
    tags: ['SWIFT', 'Cover'],
    icon: Landmark,
    tone: 'violet' as const,
  },
  {
    ext: 'CAMT.053',
    label: 'ISO 20022 statement',
    tags: ['Balance', 'Charges'],
    icon: Globe2,
    tone: 'accent' as const,
  },
  {
    ext: 'CAMT.054',
    label: 'Debit / credit notice',
    tags: ['ISO 20022', 'Notice'],
    icon: Globe2,
    tone: 'cyan' as const,
  },
  {
    ext: 'PAIN.001',
    label: 'SEPA credit transfer',
    tags: ['SEPA', 'SCT'],
    icon: Landmark,
    tone: 'amber' as const,
  },
  {
    ext: 'PDF',
    label: 'Invoices & statements',
    tags: ['OCR', 'Vision'],
    icon: FileText,
    tone: 'rose' as const,
  },
  {
    ext: 'XML',
    label: 'ISO 20022 & custom',
    tags: ['Schema', 'XPath'],
    icon: Braces,
    tone: 'cyan' as const,
  },
  {
    ext: 'XLSX',
    label: 'Accounting workbooks',
    tags: ['Sheets', 'Tables'],
    icon: FileSpreadsheet,
    tone: 'amber' as const,
  },
  {
    ext: 'API',
    label: 'Live system sync',
    tags: ['REST', 'GraphQL'],
    icon: Webhook,
    tone: 'accent' as const,
  },
];

const connectorGroups = [
  {
    title: 'Payment platforms',
    items: ['Wise', 'Stripe', 'PayPal', 'Payoneer', 'Upwork', 'Adyen'],
  },
  {
    title: 'Banking rails',
    items: ['SWIFT', 'SEPA', 'Fedwire', 'CHAPS', 'ACH'],
  },
  {
    title: 'Accounting & ERP',
    items: ['QuickBooks', 'Xero', 'NetSuite', 'SAP S/4HANA', 'Oracle'],
  },
];

const toneIcon = {
  accent: 'text-lp-accent',
  cyan: 'text-lp-cyan',
  violet: 'text-lp-violet',
  amber: 'text-lp-amber',
  rose: 'text-lp-rose',
};

export function Providers() {
  return (
    <Section id="formats" labelledBy="providers-title">
      <SectionHeading
        id="providers-title"
        index="05"
        eyebrow="Source coverage"
        meta="11 parsers / field-level provenance"
        title={
          <>
            Eleven formats.
            <span className="text-lp-muted"> One evidence graph.</span>
          </>
        }
        description="Messy exports are the normal case. CorridorAudit normalizes them without dropping the source field that produced each number."
      />

      <div className="grid gap-4 lg:grid-cols-[1.18fr_.82fr]">
        <Stagger className="grid grid-cols-2 gap-2.5 xl:grid-cols-3" delay={0.04}>
          {formats.map((format) => {
            const Icon = format.icon;
            return (
              <StaggerItem key={format.ext}>
                <div className="lp-interactive-card group h-full rounded-xl border border-lp-line bg-lp-panel p-3.5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-lp-line-strong">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-mono text-[13px] font-semibold text-lp-ink">
                      <Icon className={`h-4 w-4 ${toneIcon[format.tone]}`} aria-hidden="true" />
                      {format.ext}
                    </span>
                    <StatusDot tone={format.tone} />
                  </div>
                  <p className="mt-2 text-[11px] leading-4 text-lp-muted">{format.label}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {format.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-lp-line px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-lp-faint"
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

        <div className="grid gap-4">
          <Reveal delay={0.08}>
            <Panel className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <PanelLabel>Connector catalog</PanelLabel>
                  <h3 className="mt-2 text-lg font-semibold tracking-[-0.02em] text-lp-ink">
                    Where evidence lives
                  </h3>
                </div>
                <Layers className="h-5 w-5 text-lp-cyan" aria-hidden="true" />
              </div>

              <div className="mt-4 space-y-4">
                {connectorGroups.map((group) => (
                  <div key={group.title}>
                    <div className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-lp-faint">
                      <Database className="h-3 w-3" aria-hidden="true" />
                      {group.title}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {group.items.map((item) => (
                        <span
                          key={item}
                          className="rounded-md border border-lp-line bg-lp-inset px-2 py-1 font-mono text-[9px] text-lp-muted"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-between rounded-lg border border-lp-line bg-lp-inset px-3 py-2.5 font-mono text-[8px] uppercase tracking-[0.12em] text-lp-faint">
                <span>source</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                <span>normalize</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                <span className="text-lp-accent">evidence</span>
              </div>
            </Panel>
          </Reveal>

          <Reveal delay={0.14}>
            <Panel className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <PanelLabel>Provenance guarantee</PanelLabel>
                <Tag tone="accent">No data loss</Tag>
              </div>
              <p className="mt-3 text-[12px] leading-5 text-lp-muted">
                Every extracted field keeps a pointer to its source record, raw excerpt and parser
                version. Re-running an audit produces the same evidence graph.
              </p>
              <div className="mt-3 flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-lp-accent">
                <StatusDot />
                Deterministic re-parse
              </div>
            </Panel>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}
