'use client';

import type { CSSProperties } from 'react';
import { useScrollVisibility } from '@/web/lib/useScrollVisibility';

export function ScrollBar({
  value,
  className,
  delay = 0,
}: {
  value: number;
  className: string;
  delay?: number;
}) {
  const { ref, isVisible, isReady } = useScrollVisibility<HTMLDivElement>();
  const boundedValue = Math.max(0, Math.min(100, value));

  return (
    <div
      ref={ref}
      className="lp-scroll-bar-observer h-full w-full"
      data-scroll-visible={isVisible}
      data-scroll-ready={isReady}
      aria-hidden="true"
    >
      <div
        className={`lp-scroll-bar ${className}`}
        style={{
          width: `${isReady && !isVisible ? 0 : boundedValue}%`,
          '--lp-bar-target': `${boundedValue}%`,
          transitionDelay: `${delay}ms`,
        } as CSSProperties}
      />
    </div>
  );
}
