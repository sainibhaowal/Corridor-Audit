'use client';

import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { cn } from '@/web/lib/utils';
import { PanelLabel, StatusDot, toneSoftVars, toneVars, type Tone } from '@/web/components/visuals/Panel';
import { ViewportIcon } from '@/web/components/visuals/ViewportIcon';

export type OrbitAgent = {
  code: string;
  name: string;
  tone: Tone;
  icon: ReactNode;
};

const positions = [
  { left: '50%', top: '9%' },
  { left: '91%', top: '50%' },
  { left: '50%', top: '91%' },
  { left: '9%', top: '50%' },
];

export function AgentOrbit({
  agents,
  active,
  onSelect,
}: {
  agents: OrbitAgent[];
  active: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="w-full">
      <div className="mb-3 flex items-center justify-between gap-3">
        <PanelLabel>Agent mesh / Mozaik 6.0</PanelLabel>
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-lp-faint">
          click a node
        </span>
      </div>
      <div className="lp-hover-graphic relative mx-auto aspect-square w-full max-w-[470px]">
      <div className="absolute inset-[5%] rounded-full border border-lp-line" aria-hidden="true" />
      <div
        className="absolute inset-[20%] rounded-full border border-dashed border-lp-line-strong"
        aria-hidden="true"
      />
      <div className="absolute inset-[34%] rounded-full border border-lp-line" aria-hidden="true" />

      <div
        className="absolute inset-[5%] animate-lp-orbit motion-reduce:animate-none"
        aria-hidden="true"
      >
        <span className="absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lp-cyan shadow-[0_0_14px_var(--lp-cyan)]" />
        <span className="absolute bottom-0 left-1/2 h-1 w-1 -translate-x-1/2 translate-y-1/2 rounded-full bg-lp-violet" />
      </div>
      <div
        className="absolute inset-[20%] animate-lp-orbit-reverse motion-reduce:animate-none"
        aria-hidden="true"
      >
        <span className="absolute left-0 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lp-amber shadow-[0_0_10px_var(--lp-amber)]" />
      </div>

      <div
        className="absolute left-1/2 top-1/2 h-px w-[82%] -translate-x-1/2 -translate-y-1/2 bg-lp-line"
        aria-hidden="true"
      />
      <div
        className="absolute left-1/2 top-1/2 h-[82%] w-px -translate-x-1/2 -translate-y-1/2 bg-lp-line"
        aria-hidden="true"
      />

      {agents.map((agent, index) => {
        const isActive = active === index;
        const position = positions[index] ?? positions[0];
        return (
          <button
            key={agent.code}
            type="button"
            onClick={() => onSelect(index)}
            aria-pressed={isActive}
            aria-label={`Inspect ${agent.name} agent`}
            className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2"
            style={position}
          >
            <span
              className={cn(
                'flex h-12 w-12 items-center justify-center rounded-2xl border bg-lp-solid transition-all duration-300 sm:h-14 sm:w-14',
                isActive
                  ? 'scale-105'
                  : 'border-lp-line text-lp-muted hover:border-lp-line-strong hover:text-lp-soft'
              )}
              style={
                isActive
                  ? {
                      borderColor: toneVars[agent.tone],
                      color: toneVars[agent.tone],
                      backgroundColor: toneSoftVars[agent.tone],
                      boxShadow: `0 0 34px ${toneSoftVars[agent.tone]}`,
                    }
                  : undefined
              }
            >
              <ViewportIcon>{agent.icon}</ViewportIcon>
            </span>
            <span
              className={cn(
                'font-mono text-[9px] font-semibold uppercase tracking-[0.18em] transition-colors',
                isActive ? 'text-lp-ink' : 'text-lp-faint'
              )}
            >
              {agent.code}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={() => onSelect(4)}
        aria-pressed={active === 4}
        aria-label="Inspect the Lead Auditor"
        className={cn(
          'absolute left-1/2 top-1/2 z-30 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-full border text-center transition-all duration-300',
          active === 4 ? 'scale-105' : 'border-lp-line hover:border-lp-rose-line'
        )}
        style={
          active === 4
            ? {
                borderColor: 'var(--lp-rose)',
                background:
                  'linear-gradient(145deg, var(--lp-rose-soft), var(--lp-violet-soft))',
                boxShadow: '0 0 46px var(--lp-rose-soft)',
              }
            : {
                background:
                  'linear-gradient(145deg, var(--lp-rose-soft), var(--lp-violet-soft))',
              }
        }
      >
        <StatusDot tone="rose" pulse className="absolute right-4 top-4" />
        <ViewportIcon>
          <ShieldCheck
            className={cn('h-6 w-6', active === 4 ? 'text-lp-rose' : 'text-lp-soft')}
            aria-hidden="true"
          />
        </ViewportIcon>
        <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-lp-faint">
          Lead
        </span>
        <span className="text-[10px] font-semibold text-lp-ink">Auditor</span>
      </button>
      </div>
    </div>
  );
}
