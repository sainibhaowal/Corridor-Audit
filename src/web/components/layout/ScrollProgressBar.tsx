'use client';

import { motion } from 'framer-motion';
import { useScrollProgress } from '@/web/hooks/useScrollProgress';
import { useActiveSection } from '@/web/hooks/useActiveSection';
import { cn } from '@/web/lib/utils';

interface ScrollProgressBarProps {
  className?: string;
  showPercentage?: boolean;
  sections?: Array<{ id: string; label: string; number: string }>;
}

export function ScrollProgressBar({
  className,
  showPercentage = false,
  sections = [],
}: ScrollProgressBarProps) {
  const { progress, isScrolling } = useScrollProgress();
  const active = useActiveSection(sections.map((section) => section.id));
  const percentage = Math.round(progress * 100);

  return (
    <>
      <div
        className={cn('fixed inset-x-0 top-0 z-[100] h-[2px] bg-transparent', className)}
        aria-hidden="true"
      >
        <motion.div
          className="h-full origin-left bg-gradient-to-r from-lp-accent via-lp-cyan to-lp-violet"
          initial={false}
          animate={{ scaleX: progress }}
          transition={{ duration: 0.1, ease: 'linear' }}
        />
      </div>

      {sections.length > 0 && (
        <nav
          className="fixed right-5 top-1/2 z-[90] hidden -translate-y-1/2 flex-col items-end gap-2 2xl:flex"
          aria-label="Page sections"
        >
          {sections.map((section) => {
            const current = active === section.id;
            return (
              <a
                key={section.id}
                href={`#${section.id}`}
                aria-current={current ? 'true' : undefined}
                aria-label={`Go to ${section.label}`}
                className="group flex items-center gap-3 py-1"
              >
                <span
                  className={cn(
                    'font-mono text-[9px] uppercase tracking-[0.18em] transition-all duration-200',
                    current
                      ? 'text-lp-accent opacity-100'
                      : 'text-lp-faint opacity-0 group-hover:opacity-100'
                  )}
                >
                  {section.label}
                </span>
                <span
                  className={cn(
                    'h-px transition-all duration-300',
                    current
                      ? 'w-8 bg-lp-accent'
                      : 'w-4 bg-lp-line-strong group-hover:w-6 group-hover:bg-lp-faint'
                  )}
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    'font-mono text-[9px] tabular-nums transition-colors',
                    current ? 'text-lp-accent' : 'text-lp-faint'
                  )}
                >
                  {section.number}
                </span>
              </a>
            );
          })}
        </nav>
      )}

      {showPercentage && (
        <div
          className={cn(
            'fixed bottom-5 left-5 z-[90] hidden items-center gap-2 rounded-full border border-lp-line bg-lp-panel px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-lp-muted backdrop-blur-md transition-opacity duration-300 md:flex',
            isScrolling ? 'opacity-100' : 'opacity-0'
          )}
          aria-hidden="true"
        >
          <span className="h-1 w-1 rounded-full bg-lp-accent" />
          {percentage}% / scroll
        </div>
      )}
    </>
  );
}
