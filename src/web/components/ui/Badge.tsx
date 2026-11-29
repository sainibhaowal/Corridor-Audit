'use client';

import { forwardRef, HTMLAttributes } from 'react';
import { cn } from '@/web/lib/utils';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'emerald' | 'violet' | 'amber' | 'rose' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  dot?: boolean;
  icon?: React.ReactNode;
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({
    variant = 'default',
    size = 'md',
    dot = false,
    icon,
    className,
    children,
    ...props
  }, ref) => {
    const variants = {
      default: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
      warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
      danger: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
      info: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400',
      emerald: 'bg-emerald-600 text-white',
      violet: 'bg-violet-600 text-white',
      amber: 'bg-amber-600 text-white',
      rose: 'bg-rose-600 text-white',
      outline: 'bg-transparent border-2 border-current text-current',
    };

    const sizes = {
      sm: 'px-2 py-0.5 text-xs gap-1',
      md: 'px-2.5 py-1 text-sm gap-1.5',
      lg: 'px-3 py-1.5 text-base gap-2',
    };

    return (
      <span
        ref={ref}
        className={cn(
          'inline-flex items-center font-semibold rounded-full border',
          variants[variant],
          sizes[size],
          'border-transparent',
          className
        )}
        {...props}
      >
        {dot && <span className={cn('w-1.5 h-1.5 rounded-full', 'bg-current')} />}
        {icon && <span aria-hidden="true">{icon}</span>}
        {children}
      </span>
    );
  }
);

Badge.displayName = 'Badge';

export const StatusBadge = ({ status, className }: { status: 'active' | 'pending' | 'completed' | 'failed' | 'queued'; className?: string }) => {
  const variants = {
    active: 'emerald' as const,
    pending: 'amber' as const,
    completed: 'success' as const,
    failed: 'danger' as const,
    queued: 'info' as const,
  };

  const labels = {
    active: 'Active',
    pending: 'Pending',
    completed: 'Completed',
    failed: 'Failed',
    queued: 'Queued',
  };

  return <Badge variant={variants[status]} className={className}>{labels[status]}</Badge>;
};