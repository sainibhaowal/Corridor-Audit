'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Menu, Moon, Sun, X } from 'lucide-react';
import { cn } from '@/web/lib/utils';
import { StatusDot } from '@/web/components/visuals/Panel';

const navItems = [
  { label: 'Capabilities', href: '#features' },
  { label: 'Pipeline', href: '#pipeline' },
  { label: 'Agents', href: '#agents' },
  { label: 'Security', href: '#security' },
  { label: 'Formats', href: '#formats' },
  { label: 'Analytics', href: '#analytics' },
];

type Theme = 'dark' | 'light';

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> };
};

export function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>('dark');
  const themeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem('landing-theme') || localStorage.getItem('corridor-theme');
    const initial: Theme = saved === 'light' ? 'light' : 'dark';
    setTheme(initial);
    document.documentElement.dataset.theme = initial;
    document.documentElement.classList.toggle('dark', initial === 'dark');
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    const bounds = themeButtonRef.current?.getBoundingClientRect();

    if (bounds) {
      root.style.setProperty('--theme-origin-x', `${bounds.left + bounds.width / 2}px`);
      root.style.setProperty('--theme-origin-y', `${bounds.top + bounds.height / 2}px`);
    }

    const apply = () => {
      root.dataset.theme = next;
      root.classList.toggle('dark', next === 'dark');
      localStorage.setItem('landing-theme', next);
      localStorage.setItem('corridor-theme', next);
      setTheme(next);
    };

    const transitionDocument = document as ViewTransitionDocument;
    if (
      transitionDocument.startViewTransition &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      root.classList.add('theme-transition');
      const transition = transitionDocument.startViewTransition(apply);
      void transition.finished.then(
        () => root.classList.remove('theme-transition'),
        () => root.classList.remove('theme-transition')
      );
    } else {
      apply();
    }
  };

  return (
    <header className="fixed inset-x-0 top-0 z-[80]">
      <div className="hidden border-b border-lp-line bg-lp-bg sm:block">
        <div className="mx-auto flex h-8 max-w-7xl items-center justify-between px-5 font-mono text-[9px] uppercase tracking-[0.18em] text-lp-faint sm:px-8 lg:px-10">
          <span className="flex items-center gap-2">
            <StatusDot pulse />
            All systems nominal
          </span>
          <span className="hidden md:block">
            Mozaik 6.0 <span className="mx-2 text-lp-line-strong">/</span> 4+1 agents online
            <span className="mx-2 text-lp-line-strong">/</span> 11 parsers ready
          </span>
          <span className="flex items-center gap-2">
            <span className="text-lp-accent">v0.3.0</span>
            <span className="text-lp-line-strong">/</span>
            <span>UTC</span>
          </span>
        </div>
      </div>

      <div
        className={cn(
          'border-b transition-all duration-300',
          scrolled
            ? 'border-lp-line bg-lp-bg shadow-[0_18px_50px_-30px_rgba(0,0,0,0.9)]'
            : 'border-transparent bg-transparent'
        )}
      >
        <nav
          className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5 sm:px-8 lg:px-10"
          aria-label="Main navigation"
        >
          <Link
            href="/"
            className="flex flex-none items-center gap-2.5"
            aria-label="CorridorAudit home"
          >
            <span className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-lp-accent-line bg-lp-accent-soft">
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
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-semibold tracking-[-0.02em] text-lp-ink">
                Corridor<span className="text-lp-accent">Audit</span>
              </span>
              <span className="mt-1 font-mono text-[8px] uppercase tracking-[0.28em] text-lp-faint">
                Settlement forensics
              </span>
            </span>
          </Link>

          <div className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group relative px-3 py-2 text-[13px] font-medium text-lp-muted transition-colors hover:text-lp-ink"
              >
                {item.label}
                <span
                  className="absolute inset-x-3 -bottom-0.5 h-px scale-x-0 bg-gradient-to-r from-transparent via-lp-accent to-transparent transition-transform duration-300 group-hover:scale-x-100"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="mr-1 hidden rounded-full border border-lp-line px-2.5 py-1 font-mono text-[9px] tracking-[0.12em] text-lp-faint xl:block">
              v0.3.0
            </span>
            <button
              ref={themeButtonRef}
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-lp-line text-lp-muted transition-colors hover:border-lp-line-strong hover:text-lp-ink"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <Link
              href="/login"
              className="hidden rounded-lg px-3 py-2 text-[13px] font-medium text-lp-muted transition-colors hover:text-lp-ink sm:block"
            >
              Sign in
            </Link>
            <Link
              href="/login?next=%2Fworkspace%2Flive-agent-stream"
              className="group hidden items-center gap-1.5 rounded-lg border border-lp-accent-line bg-lp-accent-soft px-3.5 py-2 text-[13px] font-semibold text-lp-accent transition-colors hover:border-lp-accent hover:bg-lp-accent hover:text-lp-bg sm:inline-flex"
            >
              Open console
              <ArrowUpRight
                className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((open) => !open)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-lp-line text-lp-muted transition-colors hover:text-lp-ink lg:hidden"
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
              aria-label="Toggle menu"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </nav>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="mobile-menu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="max-h-[calc(100vh-4rem)] overflow-y-auto border-b border-lp-line bg-lp-bg px-5 pb-8 pt-4 shadow-2xl sm:px-8 lg:hidden"
          >
            <div className="flex flex-col divide-y divide-lp-line">
              {navItems.map((item, index) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-between py-3.5 text-[15px] font-medium text-lp-soft transition-colors hover:text-lp-ink"
                >
                  <span>{item.label}</span>
                  <span className="font-mono text-[10px] text-lp-faint">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </Link>
              ))}
            </div>
            <div className="mt-6 grid gap-2">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="flex h-11 items-center justify-center rounded-xl border border-lp-line text-[14px] font-medium text-lp-soft"
              >
                Sign in
              </Link>
              <Link
                href="/login?next=%2Fworkspace%2Flive-agent-stream"
                onClick={() => setMobileOpen(false)}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-lp-accent text-[14px] font-semibold text-lp-bg"
              >
                Open mission control
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-lp-line py-2.5 text-[12px] text-lp-muted"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
              Switch to {theme === 'dark' ? 'light' : 'dark'} theme
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
