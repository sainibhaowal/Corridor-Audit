import { cn } from '@/web/lib/utils';
import type { HTMLAttributes, ReactNode } from 'react';

export type Tone = 'accent' | 'cyan' | 'violet' | 'amber' | 'rose' | 'neutral';

const tagTones: Record<Tone, string> = {
  accent: 'border-lp-accent-line bg-lp-accent-soft text-lp-accent',
  cyan: 'border-lp-cyan-line bg-lp-cyan-soft text-lp-cyan',
  violet: 'border-lp-violet-line bg-lp-violet-soft text-lp-violet',
  amber: 'border-lp-amber-line bg-lp-amber-soft text-lp-amber',
  rose: 'border-lp-rose-line bg-lp-rose-soft text-lp-rose',
  neutral: 'border-lp-line bg-lp-hover text-lp-muted',
};

const dotTones: Record<Tone, string> = {
  accent: 'bg-lp-accent',
  cyan: 'bg-lp-cyan',
  violet: 'bg-lp-violet',
  amber: 'bg-lp-amber',
  rose: 'bg-lp-rose',
  neutral: 'bg-lp-faint',
};

export const toneVars: Record<Tone, string> = {
  accent: 'var(--lp-accent)',
  cyan: 'var(--lp-cyan)',
  violet: 'var(--lp-violet)',
  amber: 'var(--lp-amber)',
  rose: 'var(--lp-rose)',
  neutral: 'var(--lp-faint)',
};

export const toneSoftVars: Record<Tone, string> = {
  accent: 'var(--lp-accent-soft)',
  cyan: 'var(--lp-cyan-soft)',
  violet: 'var(--lp-violet-soft)',
  amber: 'var(--lp-amber-soft)',
  rose: 'var(--lp-rose-soft)',
  neutral: 'var(--lp-hover)',
};

export function Panel({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'lp-interactive-card relative overflow-hidden rounded-2xl border border-lp-line bg-lp-panel shadow-lp-card backdrop-blur-md',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function PanelLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-lp-faint',
        className
      )}
    >
      {children}
    </span>
  );
}

export function Tag({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.1em]',
        tagTones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatusDot({
  tone = 'accent',
  pulse = false,
  className,
}: {
  tone?: Tone;
  pulse?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('relative inline-flex h-1.5 w-1.5 flex-none', className)} aria-hidden="true">
      {pulse && (
        <span
          className={cn('absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping', dotTones[tone])}
        />
      )}
      <span className={cn('relative h-1.5 w-1.5 rounded-full', dotTones[tone])} />
    </span>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px w-full bg-lp-line', className)} />;
}
