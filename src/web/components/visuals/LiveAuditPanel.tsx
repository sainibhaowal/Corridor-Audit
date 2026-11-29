'use client';

import { motion } from 'framer-motion';
import {
  BadgeCheck,
  Check,
  FileText,
  Fingerprint,
  Landmark,
  LineChart,
  Radar,
} from 'lucide-react';
import { Panel, PanelLabel, StatusDot } from '@/web/components/visuals/Panel';

const agents = [
  {
    code: 'TRM',
    name: 'Terms',
    detail: 'Invoice · VAT · SHA',
    ms: '42ms',
    tone: 'accent' as const,
    icon: FileText,
  },
  {
    code: 'FX',
    name: 'FX',
    detail: 'EUR/EUR · 0.0 bps',
    ms: '31ms',
    tone: 'cyan' as const,
    icon: LineChart,
  },
  {
    code: 'WIR',
    name: 'Wire',
    detail: 'WISE-TR-81001 · €10.00',
    ms: '58ms',
    tone: 'violet' as const,
    icon: Landmark,
  },
  {
    code: 'ANM',
    name: 'Anomaly',
    detail: 'z 0.4 · no outlier',
    ms: '27ms',
    tone: 'amber' as const,
    icon: Radar,
  },
];

const tones = {
  accent: { text: 'text-lp-accent', bg: 'bg-lp-accent-soft', border: 'border-lp-accent-line' },
  cyan: { text: 'text-lp-cyan', bg: 'bg-lp-cyan-soft', border: 'border-lp-cyan-line' },
  violet: { text: 'text-lp-violet', bg: 'bg-lp-violet-soft', border: 'border-lp-violet-line' },
  amber: { text: 'text-lp-amber', bg: 'bg-lp-amber-soft', border: 'border-lp-amber-line' },
};

export function LiveAuditPanel() {
  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute -inset-8 rounded-[2.5rem] blur-3xl"
        style={{
          background:
            'linear-gradient(135deg, var(--lp-accent-soft), var(--lp-cyan-soft), var(--lp-violet-soft))',
        }}
        aria-hidden="true"
      />

      <Panel className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-24 animate-lp-scan bg-gradient-to-b from-transparent via-lp-accent-soft to-transparent motion-reduce:animate-none"
          aria-hidden="true"
        />

        <div className="relative flex items-center justify-between border-b border-lp-line px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-lp-accent-line bg-lp-accent-soft text-lp-accent">
              <Radar className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <div className="text-[13px] font-semibold text-lp-ink">Live audit run</div>
              <div className="mt-0.5 font-mono text-[9px] tracking-[0.14em] text-lp-faint">
                CASE-2026-001 · WISE → EUR
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-lp-accent-line bg-lp-accent-soft px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-lp-accent">
            <StatusDot />
            Balanced
          </span>
        </div>

        <div className="relative grid grid-cols-3 divide-x divide-lp-line border-b border-lp-line">
          <div className="px-4 py-3.5 sm:px-5">
            <PanelLabel>Invoiced</PanelLabel>
            <div className="mt-1.5 font-mono text-lg font-semibold tracking-tight text-lp-ink">
              €4,200<span className="text-xs text-lp-faint">.00</span>
            </div>
          </div>
          <div className="px-4 py-3.5 sm:px-5">
            <PanelLabel>Settled</PanelLabel>
            <div className="mt-1.5 font-mono text-lg font-semibold tracking-tight text-lp-ink">
              €4,190<span className="text-xs text-lp-faint">.00</span>
            </div>
          </div>
          <div className="px-4 py-3.5 sm:px-5">
            <PanelLabel>Unexplained</PanelLabel>
            <div className="mt-1.5 font-mono text-lg font-semibold tracking-tight text-lp-accent">
              €0<span className="text-xs text-lp-faint">.00</span>
            </div>
          </div>
        </div>

        <div className="relative px-4 py-4 sm:px-5">
          <div className="mb-3 flex items-center justify-between">
            <PanelLabel>Agent evidence</PanelLabel>
            <span className="font-mono text-[9px] tracking-[0.12em] text-lp-faint">04 / 04 VERIFIED</span>
          </div>
          <div className="space-y-2">
            {agents.map((agent, index) => {
              const Icon = agent.icon;
              const tone = tones[agent.tone];
              return (
                <motion.div
                  key={agent.code}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.45 + index * 0.1, duration: 0.45 }}
                  className="flex items-center gap-3 rounded-lg border border-lp-line bg-lp-hover px-3 py-2"
                >
                  <span
                    className={`flex h-6 w-6 flex-none items-center justify-center rounded-md border ${tone.border} ${tone.bg} ${tone.text}`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold text-lp-soft">{agent.name}</span>
                      <span className="font-mono text-[9px] text-lp-faint">{agent.ms}</span>
                    </div>
                    <div className="truncate font-mono text-[9px] text-lp-muted">{agent.detail}</div>
                  </div>
                  <Check className="h-3.5 w-3.5 flex-none text-lp-accent" aria-hidden="true" />
                </motion.div>
              );
            })}
          </div>
        </div>

        <div className="relative mx-4 mb-4 rounded-xl border border-lp-accent-line bg-lp-accent-soft p-3 sm:mx-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-lp-accent">
                Lead Auditor
              </div>
              <div className="mt-0.5 text-[12px] font-semibold text-lp-ink">
                Settlement reconciled
              </div>
            </div>
            <BadgeCheck className="h-5 w-5 text-lp-accent" aria-hidden="true" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[9px] text-lp-muted">
            <span className="inline-flex items-center gap-1">
              <Fingerprint className="h-3 w-3 text-lp-accent" aria-hidden="true" />
              ed25519:8f3a…c21d
            </span>
            <span className="text-lp-faint">·</span>
            <span>1 gate cleared</span>
            <span className="text-lp-faint">·</span>
            <span>0 drift</span>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-lp-line px-4 py-2.5 font-mono text-[9px] tracking-[0.08em] text-lp-faint sm:px-5">
          <span>SOURCE → EVIDENCE → VERDICT</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1 w-1 rounded-full bg-lp-cyan" aria-hidden="true" />
            ILLUSTRATIVE
          </span>
        </div>
      </Panel>

      <div
        className="absolute -right-3 -top-5 hidden rounded-lg border border-lp-line bg-lp-solid px-3 py-2 font-mono text-[10px] text-lp-muted shadow-lp-card sm:block"
        aria-hidden="true"
      >
        FX · EUR/EUR <span className="ml-2 text-lp-cyan">0.0 bps</span>
      </div>
      <div
        className="absolute -bottom-8 -left-6 hidden rounded-lg border border-lp-line bg-lp-solid px-3 py-2 font-mono text-[10px] text-lp-muted shadow-lp-card sm:block"
        aria-hidden="true"
      >
        4+1 AGENTS <span className="ml-2 text-lp-accent">in sync</span>
      </div>
    </div>
  );
}
