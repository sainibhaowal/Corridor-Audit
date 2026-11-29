'use client';

import { Fragment, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/web/lib/utils';

export function CopyCommand({
  command,
  label,
  className,
}: {
  command: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl border border-lp-line bg-lp-inset px-3 py-2.5',
        className
      )}
    >
      <span className="font-mono text-[11px] text-lp-accent" aria-hidden="true">
        $
      </span>
      <code className="min-w-0 flex-1 break-words font-mono text-[11px] leading-5 text-lp-soft sm:truncate sm:text-xs">
        {command.split(' ').map((token, index, tokens) => (
          <Fragment key={`${token}-${index}`}>
            <span className="whitespace-nowrap">{token}</span>
            {index < tokens.length - 1 ? ' ' : null}
          </Fragment>
        ))}
      </code>
      {label && (
        <span className="hidden font-mono text-[9px] uppercase tracking-[0.18em] text-lp-faint sm:block">
          {label}
        </span>
      )}
      <button
        type="button"
        onClick={copy}
        className="inline-flex h-7 w-7 flex-none items-center justify-center rounded-md border border-lp-line text-lp-muted transition-colors hover:border-lp-line-strong hover:text-lp-ink"
        aria-label={copied ? 'Command copied' : 'Copy command'}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-lp-accent" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
