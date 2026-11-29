'use client';

import Link from 'next/link';
import { ArrowUpRight, BookOpen, Terminal } from 'lucide-react';
import { CopyCommand } from '@/web/components/visuals/CopyCommand';
import { Panel, PanelLabel, StatusDot } from '@/web/components/visuals/Panel';
import { Reveal } from '@/web/components/motion/Reveal';

const install = 'npm i -g corridor-audit';
const run = 'corridor-audit case-2026-001.json';

const facts = [
  { label: 'Runtime', value: 'Node 22.5+' },
  { label: 'License', value: 'MIT' },
  { label: 'Proof', value: 'Ed25519' },
  { label: 'Data', value: 'Local-first' },
];

export function Cta() {
  return (
    <section id="cta" className="relative overflow-hidden border-t border-lp-line py-24 sm:py-28 lg:py-32">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[520px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-lp-glow blur-[72px] sm:blur-[100px] lg:blur-[140px]" />
        <div className="absolute inset-0 bg-lp-grid bg-[size:56px_56px] opacity-40" />
      </div>

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <Reveal>
          <Panel className="overflow-hidden">
            <div className="grid grid-cols-1 gap-10 p-6 sm:p-10 lg:grid-cols-[1.1fr_.9fr] lg:gap-14 lg:p-12">
              <div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-lp-accent">
                    08
                  </span>
                  <span className="h-px w-9 bg-lp-accent-line" aria-hidden="true" />
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-lp-faint">
                    Run an audit
                  </span>
                </div>

                <h2 className="mt-5 text-balance text-[clamp(2rem,4vw,3.4rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-lp-ink">
                  Put a corridor
                  <br />
                  <span className="text-lp-accent">on the record.</span>
                </h2>

                <p className="mt-5 max-w-lg text-[15px] leading-7 text-lp-muted">
                  Install the CLI, point it at a source bundle and get a signed verdict with the
                  evidence still attached. Or open the mission-control workspace and watch the
                  fleet run live.
                </p>

                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <Link
                    href="/workspace/live-agent-stream"
                    className="group inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-lp-accent px-5 text-[14px] font-semibold text-lp-bg shadow-lp-glow transition-all duration-200 hover:-translate-y-0.5 hover:bg-lp-ink"
                  >
                    Open mission control
                    <ArrowUpRight
                      className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                  <a
                    href="https://github.com/sainibhaowal/Corridor-Audit"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-lp-line bg-lp-hover px-5 text-[14px] font-medium text-lp-soft transition-colors hover:border-lp-line-strong hover:text-lp-ink"
                  >
                    <BookOpen className="h-4 w-4 text-lp-faint" aria-hidden="true" />
                    Read the docs
                  </a>
                </div>

                <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-lp-line bg-lp-line sm:grid-cols-4">
                  {facts.map((fact) => (
                    <div key={fact.label} className="bg-lp-bg px-3 py-3">
                      <div className="font-mono text-[12px] font-semibold text-lp-ink">
                        {fact.value}
                      </div>
                      <div className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.16em] text-lp-faint">
                        {fact.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex min-w-0 flex-col justify-center gap-3">
                <div className="flex items-center justify-between">
                  <PanelLabel>Quickstart</PanelLabel>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-lp-accent">
                    <StatusDot pulse />
                    v0.4.0
                  </span>
                </div>

                <div className="rounded-xl border border-lp-line bg-lp-inset p-3.5">
                  <div className="mb-2 flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5 text-lp-faint" aria-hidden="true" />
                    <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-lp-faint">
                      Install
                    </span>
                  </div>
                  <CopyCommand command={install} />
                </div>

                <div className="rounded-xl border border-lp-line bg-lp-inset p-3.5">
                  <div className="mb-2 flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5 text-lp-faint" aria-hidden="true" />
                    <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-lp-faint">
                      Audit
                    </span>
                  </div>
                  <CopyCommand command={run} />
                </div>

                <div className="rounded-xl border border-lp-line bg-lp-hover px-3.5 py-3 font-mono text-[10px] leading-5 text-lp-muted">
                  <span className="text-lp-accent">→</span> verdict RECONCILED · 0¢ drift
                  <br />
                  <span className="text-lp-accent">→</span> proof ed25519:8f3a…c21d
                </div>

                <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.14em] text-lp-faint">
                  Demo case included in the repository dataset
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-lp-line px-6 py-3 font-mono text-[8px] uppercase tracking-[0.14em] text-lp-faint sm:px-10 lg:px-12">
              <span>CorridorAudit / settlement forensics platform</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1 w-1 rounded-full bg-lp-accent" aria-hidden="true" />
                Deterministic · source-linked · signed
              </span>
            </div>
          </Panel>
        </Reveal>
      </div>
    </section>
  );
}
