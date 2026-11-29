import { cn } from '@/web/lib/utils';
import type { ReactNode } from 'react';
import { Reveal } from '@/web/components/motion/Reveal';

export function SectionHeading({
  id,
  index,
  eyebrow,
  title,
  description,
  meta,
  className,
}: {
  id: string;
  index: string;
  eyebrow: string;
  title: ReactNode;
  description?: string;
  meta?: string;
  className?: string;
}) {
  return (
    <Reveal className={cn('mb-12 lg:mb-16', className)}>
      <div className="grid gap-7 lg:grid-cols-[1.08fr_.92fr] lg:items-end">
        <div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-lp-accent">
              {index}
            </span>
            <span className="h-px w-9 bg-lp-accent-line" aria-hidden="true" />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-lp-faint">
              {eyebrow}
            </span>
          </div>
          <h2
            id={id}
            className="mt-5 max-w-2xl text-balance text-[clamp(2rem,4vw,3.4rem)] font-semibold leading-[1.04] tracking-[-0.045em] text-lp-ink"
          >
            {title}
          </h2>
        </div>
        <div className="lg:justify-self-end">
          {meta && (
            <div className="mb-3 flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] text-lp-faint">
              <span className="h-1 w-1 rounded-full bg-lp-accent" aria-hidden="true" />
              {meta}
            </div>
          )}
          {description && (
            <p className="max-w-xl text-[15px] leading-7 text-lp-muted lg:text-right">{description}</p>
          )}
        </div>
      </div>
    </Reveal>
  );
}
