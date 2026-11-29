import Link from 'next/link';
import { ArrowUpRight, Database, ExternalLink, ShieldCheck, Terminal } from 'lucide-react';
import { StatusDot } from '@/web/components/visuals/Panel';

const repo = 'https://github.com/sainibhaowal/Corridor-Audit';

const columns = [
  {
    title: 'Platform',
    links: [
      { label: 'Capabilities', href: '#features' },
      { label: 'Pipeline', href: '#pipeline' },
      { label: 'Agent fleet', href: '#agents' },
      { label: 'Security model', href: '#security' },
      { label: 'Formats', href: '#formats' },
      { label: 'Corridor analytics', href: '#analytics' },
    ],
  },
  {
    title: 'Developers',
    links: [
      { label: 'GitHub repository', href: repo },
      { label: 'Demo dataset', href: `${repo}/tree/main/dataset` },
      { label: 'CLI reference', href: '#cta' },
      { label: 'Health API', href: '/api/health' },
      { label: 'MIT license', href: `${repo}/blob/main/LICENSE` },
    ],
  },
  {
    title: 'Control',
    links: [
      { label: 'Workspace settings', href: '#settings' },
      { label: 'Open console', href: '/login?next=%2Fworkspace%2Flive-agent-stream' },
      { label: 'Sign in', href: '/login' },
      { label: 'Security', href: '#security' },
    ],
  },
];

export function Footer() {
  return (
    <footer className="relative border-t border-lp-line">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-10">
        <div className="grid gap-12 lg:grid-cols-[1.15fr_1.85fr]">
          <div>
            <Link href="/" className="flex items-center gap-2.5" aria-label="CorridorAudit home">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-lp-accent-line bg-lp-accent-soft">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="var(--lp-accent)"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <path d="M4 18V8l8-4 8 4v10l-8 4-8-4z" opacity="0.4" />
                  <path d="M8 16V9l4-2 4 2v7l-4 2-4-2z" />
                  <path d="M12 7v10M8 12h8" opacity="0.55" />
                </svg>
              </span>
              <span className="text-[15px] font-semibold tracking-[-0.02em] text-lp-ink">
                Corridor<span className="text-lp-accent">Audit</span>
              </span>
            </Link>
            <p className="mt-5 max-w-xs text-[13px] leading-6 text-lp-muted">
              Cross-border settlement forensics. Deterministic agents, source-linked evidence and a
              verdict you can verify without trusting the operator.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-lp-accent-line bg-lp-accent-soft px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-lp-accent">
                <StatusDot pulse />
                All systems nominal
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-lp-faint">
                v0.3.0 / Mozaik 6.0
              </span>
            </div>
            <div className="mt-6 flex items-center gap-2">
              <a
                href={repo}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-lp-line px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-lp-muted transition-colors hover:border-lp-line-strong hover:text-lp-ink"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                  <path d="M12 .5C5.73.5.75 5.48.75 11.75c0 4.97 3.22 9.18 7.69 10.67.56.1.77-.24.77-.54v-1.9c-3.13.68-3.79-1.5-3.79-1.5-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.68.08-.68 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.63 1.22 3.27.93.1-.72.39-1.22.71-1.5-2.5-.29-5.13-1.25-5.13-5.57 0-1.23.44-2.23 1.16-3.02-.12-.29-.5-1.43.11-2.98 0 0 .94-.3 3.09 1.15a10.7 10.7 0 0 1 5.62 0c2.14-1.45 3.08-1.15 3.08-1.15.61 1.55.23 2.69.11 2.98.72.79 1.16 1.79 1.16 3.02 0 4.33-2.64 5.28-5.15 5.56.4.35.76 1.03.76 2.08v3.08c0 .3.2.65.78.54a11.26 11.26 0 0 0 7.68-10.67C23.25 5.48 18.27.5 12 .5Z" />
                </svg>
                GitHub
              </a>
              <a
                href={`${repo}/tree/main/dataset`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-lp-line px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-lp-muted transition-colors hover:border-lp-line-strong hover:text-lp-ink"
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                Dataset
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {columns.map((column) => (
              <div key={column.title}>
                <h3 className="font-mono text-[9px] font-semibold uppercase tracking-[0.22em] text-lp-faint">
                  {column.title}
                </h3>
                <ul className="mt-4 space-y-2.5" role="list">
                  {column.links.map((link) => {
                    const external = link.href.startsWith('http');
                    return (
                      <li key={link.label}>
                        <Link
                          href={link.href}
                          {...(external
                            ? { target: '_blank', rel: 'noopener noreferrer' }
                            : {})}
                          className="group inline-flex items-center gap-1.5 text-[13px] text-lp-muted transition-colors hover:text-lp-ink"
                        >
                          {link.label}
                          {external && (
                            <ArrowUpRight
                              className="h-3 w-3 text-lp-faint transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-lp-line pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[10px] tracking-[0.08em] text-lp-faint">
            © 2026 CorridorAudit · MIT licensed
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[9px] uppercase tracking-[0.14em] text-lp-faint">
            <span className="inline-flex items-center gap-1.5">
              <Terminal className="h-3 w-3 text-lp-accent" aria-hidden="true" />
              CLI + web workbench
            </span>
            <span className="text-lp-line-strong">/</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3 w-3 text-lp-accent" aria-hidden="true" />
              Ed25519 proof
            </span>
            <span className="text-lp-line-strong">/</span>
            <span className="inline-flex items-center gap-1.5">
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              Local-first
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
