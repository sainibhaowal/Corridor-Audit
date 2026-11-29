'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

export function useScrollProgress(trackActivity = true) {
  const [progress, setProgress] = useState(0);
  const [isScrolling, setIsScrolling] = useState(false);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const isScrollingRef = useRef(false);
  const displayedPercentageRef = useRef(0);

  const updateProgress = useCallback(() => {
    if (typeof window === 'undefined') return;
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const newProgress = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
    progressBarRef.current?.style.setProperty('transform', `scaleX(${newProgress})`);

    if (trackActivity) {
      const nextPercentage = Math.round(newProgress * 100);
      if (displayedPercentageRef.current !== nextPercentage) {
        displayedPercentageRef.current = nextPercentage;
        setProgress(newProgress);
      }
    }
  }, [trackActivity]);

  useEffect(() => {
    let scrollTimeout: ReturnType<typeof setTimeout>;
    let animationFrame = 0;

    const handleScroll = () => {
      if (trackActivity && !isScrollingRef.current) {
        isScrollingRef.current = true;
        setIsScrolling(true);
      }
      clearTimeout(scrollTimeout);
      if (!animationFrame) {
        animationFrame = requestAnimationFrame(() => {
          animationFrame = 0;
          updateProgress();
        });
      }

      if (trackActivity) {
        scrollTimeout = setTimeout(() => {
          isScrollingRef.current = false;
          setIsScrolling(false);
        }, 150);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    updateProgress();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (animationFrame) cancelAnimationFrame(animationFrame);
      clearTimeout(scrollTimeout);
    };
  }, [trackActivity, updateProgress]);

  return { progress, isScrolling, progressBarRef };
}

export function useIntersectionObserver(
  elementRef: React.RefObject<Element>,
  options: IntersectionObserverInit = {}
) {
  const [isIntersecting, setIsIntersecting] = useState(false);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => setIsIntersecting(entry.isIntersecting),
      {
        threshold: 0.1,
        rootMargin: '50px',
        ...options,
      }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [elementRef, options]);

  return isIntersecting;
}

export function useReducedMotion(): boolean {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  return prefersReducedMotion;
}
