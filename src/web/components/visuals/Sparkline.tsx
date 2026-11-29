import { cn } from '@/web/lib/utils';

export function Sparkline({
  points,
  className,
  stroke = 'var(--lp-accent)',
  height = 30,
}: {
  points: number[];
  className?: string;
  stroke?: string;
  height?: number;
}) {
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
      className={cn('block h-8 w-full', className)}
      aria-hidden="true"
    >
      <polygon points={area} fill={stroke} opacity={0.09} />
      <polyline
        points={coords}
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
