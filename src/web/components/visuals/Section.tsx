import { cn } from '@/web/lib/utils';
import { Reveal } from '@/web/components/motion/Reveal';
import type { ReactNode } from 'react';

export function Section({
  id,
  labelledBy,
  children,
  className,
}: {
  id: string;
  labelledBy?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cn('relative border-t border-lp-line py-24 sm:py-28 lg:py-32', className)}
    >
      <Reveal>
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">{children}</div>
      </Reveal>
    </section>
  );
}
