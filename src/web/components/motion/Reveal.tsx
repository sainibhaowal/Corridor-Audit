'use client';

import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react';

type RevealState = {
  observed: boolean;
  visible: boolean;
};

type StaggerContextValue = {
  step: number;
};

type RevealStyle = CSSProperties & {
  '--lp-reveal-delay'?: string;
  '--lp-reveal-y'?: string;
};

type WrapperProps = {
  children: ReactNode;
  className?: string;
};

const StaggerContext = createContext<StaggerContextValue | null>(null);

function useReveal(once: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<RevealState>({ observed: false, visible: false });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    if (!('IntersectionObserver' in window)) {
      setState({ observed: true, visible: true });
      return;
    }

    // Enter a little inside the viewport, then keep the reveal active until
    // it has moved well outside. This deadband prevents edge jitter from
    // repeatedly hiding and showing the same element.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setState({ observed: true, visible: entry.isIntersecting });
        if (once && entry.isIntersecting) observer.disconnect();
      },
      {
        threshold: 0,
        rootMargin: state.visible ? '56px 0px 56px 0px' : '-48px 0px -48px 0px',
      },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [once, state.visible]);

  return { ref, state };
}

function revealAttributes(state: RevealState) {
  return {
    'data-reveal-observed': state.observed,
    'data-reveal-visible': state.visible,
  } as const;
}

export function Reveal({
  children,
  className,
  delay = 0,
  y = 14,
  once = false,
}: WrapperProps & { delay?: number; y?: number; once?: boolean }) {
  const { ref, state } = useReveal(once);
  const style: RevealStyle = {
    '--lp-reveal-delay': `${Math.max(0, delay) * 1000}ms`,
    '--lp-reveal-y': `${Math.max(0, y)}px`,
  };

  return (
    <div ref={ref} className={['lp-reveal', className].filter(Boolean).join(' ')} style={style} {...revealAttributes(state)}>
      {children}
    </div>
  );
}

export function Stagger({ children, className, delay = 0.06 }: WrapperProps & { delay?: number }) {
  const { ref, state } = useReveal(false);
  const step = Math.max(0, delay) * 1000;
  const indexedChildren = Children.map(children, (child, index) =>
    isValidElement(child)
      ? cloneElement(child as ReactElement<{ staggerIndex?: number }>, { staggerIndex: index })
      : child,
  );

  return (
    <StaggerContext.Provider value={{ step }}>
      <div ref={ref} className={['lp-reveal-group', className].filter(Boolean).join(' ')} {...revealAttributes(state)}>
        {indexedChildren}
      </div>
    </StaggerContext.Provider>
  );
}

export function StaggerItem({
  children,
  className,
  staggerIndex = 0,
}: WrapperProps & { staggerIndex?: number }) {
  const context = useContext(StaggerContext);
  const delay = (context?.step ?? 0) * staggerIndex;
  const style: RevealStyle = { '--lp-reveal-delay': `${delay}ms`, '--lp-reveal-y': '12px' };

  return (
    <div className={['lp-reveal-item', className].filter(Boolean).join(' ')} style={style}>
      {children}
    </div>
  );
}
