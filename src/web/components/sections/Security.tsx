'use client';

import { Binary, Check, Fingerprint, GitBranch, Lock, ScanLine, ShieldCheck } from 'lucide-react';
import { Section } from '@/web/components/visuals/Section';
import { SectionHeading } from '@/web/components/visuals/SectionHeading';
import { Panel, PanelLabel, StatusDot, Tag } from '@/web/components/visuals/Panel';
import { Reveal, Stagger, StaggerItem } from '@/web/components/motion/Reveal';

const controls = [
  {
    title: 'AES-256-GCM at rest',
    detail: 'Per-workspace keys, hardware-accelerated, zero plaintext on disk.',
    icon: Lock,
    tone: 'text-lp-accent',
  },
  {
    title: 'Ed25519 artifact signatures',
    detail: 'Every artifact is signed and independently verifiable.',
    icon: Fingerprint,
    tone: 'text-lp-violet',
  },
  {
    title: 'TLS 1.3 + mTLS',
    detail: 'Mutual TLS to providers, certificate pinning, no downgrade.',
    icon: ShieldCheck,
    tone: 'text-lp-cyan',
  },
  {
    title: 'SHA-256 evidence chain',
    detail: 'Merkle-linked source files, agent outputs and exports.',
    icon: GitBranch,
    tone: 'text-lp-amber',
  },
  {
    title: 'ClamAV fail-closed scanning',
    detail: 'Every upload scanned; an unavailable scanner blocks intake.',
    icon: ScanLine,
    tone: 'text-lp-rose',
  },
  {
    title: 'Integer-only financial math',
    detail: 'Minor units, exact basis points, tax conservation by construction.',
    icon: Binary,
    tone: 'text-lp-accent',
  },
];

const proofBlocks = [
  { index: '01', label: 'source.ingest', hash: 'sha256:4c1e…9a02', time: '0.02s' },
  { index: '02', label: 'agent.attest', hash: 'sha256:b7d2…11fe', time: '0.58s' },
  { index: '03', label: 'verdict.sign', hash: 'ed25519:8f3a…c21d', time: '1.81s' },
  { index: '04', label: 'export.seal', hash: 'merkle:3e91…7bb4', time: '1.84s' },
];

export function Security() {
  return (
    <Section id="security" labelledBy="security-title">
      <SectionHeading
        id="security-title"
        index="04"
        eyebrow="Proof layer"
        meta="Verify without trusting the operator"
        title={
          <>
            The proof is the product.
            <span className="text-lp-muted"> Not a PDF footnote.</span>
          </>
        }
        description="Encrypted evidence, signed artifacts and a review trail a counterparty can verify without taking your word for it."
      />

      <div className="grid gap-4 lg:grid-cols-[1.05fr_.95fr]">
        <Stagger className="grid gap-3 sm:grid-cols-2" delay={0.06}>
          {controls.map((control) => {
            const Icon = control.icon;
            return (
              <StaggerItem key={control.title}>
                <div className="lp-interactive-card group h-full rounded-xl border border-lp-line bg-lp-panel p-4 backdrop-blur-md transition-colors hover:border-lp-line-strong">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg border border-lp-line bg-lp-inset">
                      <Icon className={`h-4 w-4 ${control.tone}`} aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-[13px] font-semibold text-lp-ink">{control.title}</h3>
                      <p className="mt-1 text-[11px] leading-5 text-lp-muted">{control.detail}</p>
                    </div>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </Stagger>

        <Reveal delay={0.1}>
          <Panel className="h-full p-5 sm:p-6">
            <div className="relative">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <PanelLabel>Proof vault / CASE-2026-002</PanelLabel>
                  <h3 className="mt-2 text-lg font-semibold tracking-[-0.02em] text-lp-ink">
                    Chain of custody
                  </h3>
                </div>
                <Tag tone="accent">
                  <StatusDot pulse />
                  Sealed
                </Tag>
              </div>

              <div className="relative mt-6">
                {proofBlocks.map((block, index) => (
                  <div
                    key={block.index}
                    className={`relative border-l border-lp-line pl-5 ${
                      index === proofBlocks.length - 1 ? 'pb-0' : 'pb-4'
                    }`}
                  >
                    <span className="absolute -left-[13px] top-0 flex h-6 w-6 items-center justify-center rounded-full border border-lp-accent-line bg-lp-solid font-mono text-[8px] text-lp-accent">
                      {block.index}
                    </span>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-[10px] text-lp-soft">{block.label}</span>
                      <Check className="h-3.5 w-3.5 text-lp-accent" aria-hidden="true" />
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3 font-mono text-[9px] text-lp-faint">
                      <span className="truncate">{block.hash}</span>
                      <span>{block.time}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-lg border border-lp-accent-line bg-lp-accent-soft px-3.5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <PanelLabel className="text-lp-accent">Merkle root</PanelLabel>
                    <div className="mt-1 font-mono text-[11px] text-lp-ink">3e91…7bb4</div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-lp-accent">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Verified
                  </span>
                </div>
              </div>
            </div>
          </Panel>
        </Reveal>
      </div>

      <Reveal delay={0.15} className="mt-5">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-lp-line bg-lp-panel px-4 py-3 backdrop-blur-md">
          <span className="mr-1 font-mono text-[9px] uppercase tracking-[0.16em] text-lp-faint">
            Control framework alignment
          </span>
          {['SOC 2', 'ISO 27001', 'GDPR', 'PCI DSS', 'PSD2', 'Open Banking'].map((item) => (
            <Tag key={item}>{item}</Tag>
          ))}
          <span className="ml-auto font-mono text-[8px] uppercase tracking-[0.1em] text-lp-faint">
            Evidence-ready controls · certification is a deployment milestone
          </span>
        </div>
      </Reveal>
    </Section>
  );
}
