import { cn } from '@/web/lib/utils';

const nodes = [
  { code: 'NYC', x: 218, y: 252 },
  { code: 'LON', x: 338, y: 176 },
  { code: 'ZRH', x: 424, y: 214 },
  { code: 'DXB', x: 502, y: 258 },
  { code: 'SGP', x: 568, y: 356 },
  { code: 'TYO', x: 636, y: 268 },
  { code: 'SYD', x: 608, y: 442 },
  { code: 'SAO', x: 290, y: 420 },
];

const routes = [
  'M218 252 Q270 148 338 176',
  'M338 176 Q430 140 502 258',
  'M502 258 Q566 276 568 356',
  'M568 356 Q620 390 608 442',
  'M290 420 Q220 350 218 252',
  'M424 214 Q462 220 502 258',
  'M568 356 Q640 320 636 268',
  'M338 176 Q384 186 424 214',
];

export function CorridorMap({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 820 620"
      fill="none"
      className={cn('h-auto w-full', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="lp-route" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--lp-accent)" stopOpacity="0.8" />
          <stop offset="55%" stopColor="var(--lp-cyan)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--lp-violet)" stopOpacity="0.75" />
        </linearGradient>
        <radialGradient id="lp-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--lp-accent)" stopOpacity="0.18" />
          <stop offset="70%" stopColor="var(--lp-cyan)" stopOpacity="0.04" />
          <stop offset="100%" stopColor="var(--lp-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="410" cy="310" r="292" fill="url(#lp-core)" />

      <g stroke="var(--lp-line)" strokeWidth="1">
        <circle cx="410" cy="310" r="252" />
        <circle cx="410" cy="310" r="252" strokeDasharray="2 11" opacity="0.55" />
        <ellipse cx="410" cy="310" rx="252" ry="78" />
        <ellipse cx="410" cy="310" rx="252" ry="158" />
        <ellipse cx="410" cy="310" rx="78" ry="252" />
        <ellipse cx="410" cy="310" rx="158" ry="252" />
        <path d="M158 310h504M410 58v504" strokeDasharray="3 13" opacity="0.65" />
      </g>

      <g>
        {routes.map((route) => (
          <path key={route} d={route} stroke="var(--lp-line-strong)" strokeWidth="1" />
        ))}
        {routes.map((route) => (
          <path
            key={`live-${route}`}
            d={route}
            stroke="url(#lp-route)"
            strokeWidth="1.4"
            strokeDasharray="4 9"
            className="animate-lp-dash motion-reduce:animate-none"
          />
        ))}
      </g>

      <g>
        {nodes.map((node) => (
          <g key={node.code}>
            <circle cx={node.x} cy={node.y} r="10" fill="var(--lp-accent-soft)" />
            <circle cx={node.x} cy={node.y} r="3" fill="var(--lp-accent)" />
            <circle
              cx={node.x}
              cy={node.y}
              r="5.5"
              stroke="var(--lp-accent-line)"
              strokeWidth="1"
            />
            <text
              x={node.x + 13}
              y={node.y - 9}
              fill="var(--lp-faint)"
              fontFamily="var(--font-mono)"
              fontSize="9"
              letterSpacing="1.6"
            >
              {node.code}
            </text>
          </g>
        ))}
      </g>

      <g>
        <path d="M410 298l12 12-12 12-12-12z" fill="var(--lp-accent)" opacity="0.9" />
        <circle cx="410" cy="310" r="22" stroke="var(--lp-accent-line)" strokeWidth="1" />
        <circle cx="410" cy="310" r="34" stroke="var(--lp-line)" strokeWidth="1" strokeDasharray="2 6" />
        <text
          x="410"
          y="362"
          textAnchor="middle"
          fill="var(--lp-faint)"
          fontFamily="var(--font-mono)"
          fontSize="8"
          letterSpacing="2.4"
        >
          EVIDENCE GRAPH
        </text>
      </g>

      <g stroke="var(--lp-line-strong)" strokeWidth="1">
        <path d="M724 44h52v52" />
        <path d="M776 524v52h-52" />
        <path d="M96 576H44v-52" />
      </g>

      <text
        x="44"
        y="612"
        fill="var(--lp-faint)"
        fontFamily="var(--font-mono)"
        fontSize="8"
        letterSpacing="1.8"
      >
        51.5074N 0.1278W / LDN
      </text>
      <text
        x="776"
        y="28"
        textAnchor="end"
        fill="var(--lp-faint)"
        fontFamily="var(--font-mono)"
        fontSize="8"
        letterSpacing="1.8"
      >
        LIVE ROUTES 08
      </text>
    </svg>
  );
}
