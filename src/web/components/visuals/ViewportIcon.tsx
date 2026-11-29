'use client';

import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

export function ViewportIcon({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion() ?? false;

  return (
    <motion.span
      initial={false}
      whileInView={reduceMotion ? undefined : { scale: [1, 0.94, 1.035, 1], rotate: [0, -3, 1, 0] }}
      whileHover={reduceMotion ? undefined : { scale: 1.08, rotate: 3, transition: { duration: 0.18 } }}
      whileTap={reduceMotion ? undefined : { scale: 0.96 }}
      viewport={{ once: false, amount: 0.85, margin: '-12% 0px -12% 0px' }}
      transition={{ duration: 0.36, delay: reduceMotion ? 0 : delay, ease: [0.22, 1, 0.36, 1] }}
      className={`inline-flex origin-center ${className ?? ''}`}
      aria-hidden="true"
    >
      {children}
    </motion.span>
  );
}
