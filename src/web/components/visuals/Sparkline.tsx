'use client';

import { cn } from '@/web/lib/utils';
import { useScrollVisibility } from '@/web/lib/useScrollVisibility';
import { useId } from 'react';

export function Sparkline({
  points,
  className,
  stroke = 'var(--lp-accent)',
  height = 30,
  delay = 0,
}: {
  points: number[];
  className?: string;
  stroke?: string;
  height?: number;
  delay?: number;
}) {
  const { ref, isVisible, isReady } = useScrollVisibility<SVGSVGElement>();
  const areaGradientId = `sparkline-fill-${useId().replace(/:/g, '')}`;
  const width = 100;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = max - min || 1;
  const coords = points
    .map((value, index) => {
      const x = (index / (points.length - 1)) * width;
      const y = height - ((value - min) / range) * (height - 8) - 4;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
  const area = `0,${height} ${coords} ${width},${height}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={cn('lp-hover-graphic block h-8 w-full', className)}
      data-scroll-visible={isVisible}
      data-scroll-ready={isReady}
      ref={ref}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={areaGradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.2" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.025" />
        </linearGradient>
      </defs>
      <polygon
        points={area}
        fill={`url(#${areaGradientId})`}
        className="lp-scroll-graph-area"
        style={{ transitionDelay: `${delay}ms` }}
      />
      <polyline
        points={coords}
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        pathLength={1}
        className="lp-scroll-graph-line"
        style={{ transitionDelay: `${delay}ms` }}
      />
    </svg>
  );
}
