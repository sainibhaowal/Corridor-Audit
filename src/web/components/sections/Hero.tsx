'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Reveal } from '@/web/components/motion/Reveal';
import { ArrowDown, ArrowUpRight, Fingerprint, ScanLine, ShieldCheck } from 'lucide-react';
import { CorridorMap } from '@/web/components/visuals/CorridorMap';
import { LiveAuditPanel } from '@/web/components/visuals/LiveAuditPanel';
import { Ticker } from '@/web/components/visuals/Ticker';
import { CopyCommand } from '@/web/components/visuals/CopyCommand';
import { StatusDot } from '@/web/components/visuals/Panel';

const stats = [
  { value: '4+1', label: 'agents' },
  { value: '11', label: 'formats' },
  { value: '0¢', label: 'drift' },
  { value: 'Ed25519', label: 'proof' },
];

export function Hero() {
  return (
    <section id="hero" className="relative overflow-hidden pt-24 sm:pt-28 lg:pt-32">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/2 top-[-220px] h-[580px] w-[980px] -translate-x-1/2 rounded-full bg-lp-glow blur-[72px] sm:blur-[100px] lg:blur-[150px]" />
        <div className="absolute right-[-180px] top-[120px] h-[440px] w-[440px] rounded-full bg-lp-violet-soft blur-[64px] sm:blur-[96px] lg:blur-[120px]" />
        <div className="absolute bottom-[-220px] left-[-120px] h-[440px] w-[440px] rounded-full bg-lp-cyan-soft blur-[64px] sm:blur-[96px] lg:blur-[120px]" />
        <CorridorMap className="absolute -right-[46%] top-[4%] w-[760px] max-w-none opacity-20 sm:-right-[30%] sm:opacity-30 lg:-right-[15%] lg:top-[-2%] lg:w-[1040px] lg:opacity-60" />
      </div>

      <Reveal>
        <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="grid items-center gap-14 pb-16 pt-6 lg:grid-cols-[1.04fr_.96fr] lg:gap-10 lg:pb-20 lg:pt-10">
          <div className="relative z-10 max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="inline-flex items-center gap-2.5 rounded-full border border-lp-accent-line bg-lp-accent-soft px-3 py-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-lp-accent sm:text-[10px]"
            >
              <StatusDot pulse />
              Settlement forensics / Mozaik 6.0
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.06 }}
              className="mt-7 text-balance text-[clamp(2.7rem,6.4vw,5.05rem)] font-semibold leading-[0.97] tracking-[-0.055em] text-lp-ink"
            >
              Every wire.
              <br />
              Every fee.
              <br />
              <span className="lp-shimmer-text animate-lp-shimmer motion-reduce:animate-none">
                Accounted for.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.14 }}
              className="mt-6 max-w-xl text-[15px] leading-7 text-lp-muted sm:text-base sm:leading-8"
            >
              CorridorAudit reconstructs cross-border payments from invoice to settlement — matching
              terms, FX, wire evidence and anomalies with deterministic agents, then sealing the
              verdict with cryptographic proof.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.22 }}
              className="mt-8 flex flex-col gap-3 sm:flex-row"
            >
              <Link
                href="/workspace/live-agent-stream"
                className="group inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-lp-accent px-5 text-[14px] font-semibold text-lp-bg shadow-lp-glow transition-all duration-200 hover:-translate-y-0.5 hover:bg-lp-ink"
              >
                Launch mission control
                <ArrowUpRight
                  className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <Link
                href="#pipeline"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-lp-line bg-lp-hover px-5 text-[14px] font-medium text-lp-soft transition-colors hover:border-lp-line-strong hover:text-lp-ink"
              >
                Trace the pipeline
                <ArrowDown className="h-4 w-4 text-lp-faint" aria-hidden="true" />
              </Link>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.3 }}
              className="mt-5 max-w-md"
            >
              <CopyCommand command="npx corridor-audit case-2026-001.json" label="CLI" />
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.38 }}
              className="mt-8 grid max-w-xl grid-cols-2 gap-px overflow-hidden rounded-xl border border-lp-line bg-lp-line sm:grid-cols-4"
            >
              {stats.map((stat) => (
                <div key={stat.label} className="bg-lp-bg px-3 py-3">
                  <div className="font-mono text-[15px] font-semibold tracking-tight text-lp-ink">
                    {stat.value}
                  </div>
                  <div className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.18em] text-lp-faint">
                    {stat.label}
                  </div>
                </div>
              ))}
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.46 }}
              className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.14em] text-lp-faint"
            >
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-lp-accent" aria-hidden="true" />
                Source-linked evidence
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ScanLine className="h-3.5 w-3.5 text-lp-cyan" aria-hidden="true" />
                Live agent trace
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Fingerprint className="h-3.5 w-3.5 text-lp-violet" aria-hidden="true" />
                Signed verdict
              </span>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full lg:ml-auto lg:max-w-[560px]"
          >
            <LiveAuditPanel />
          </motion.div>
        </div>
      </div>
      </Reveal>

      <Ticker />
    </section>
  );
}
