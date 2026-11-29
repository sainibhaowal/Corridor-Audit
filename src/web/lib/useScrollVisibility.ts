'use client';

import { useEffect, useRef, useState } from 'react';

export function useScrollVisibility<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    setIsReady(true);

    if (!('IntersectionObserver' in window)) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setIsVisible(entry.isIntersecting);
      },
      {
        threshold: 0,
        // Start only after the graphic is comfortably in view. Keep it active
        // through a wider exit margin so tiny scroll reversals at the edges
        // do not restart the line or bar animation.
        rootMargin: isVisible ? '56px 0px 56px 0px' : '-48px 0px -48px 0px',
      },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [isVisible]);

  return { ref, isVisible, isReady };
}
