'use client';

import { useEffect, useState } from 'react';

export function useActiveSection(ids: string[]) {
  const key = ids.join('|');
  const [active, setActive] = useState(ids[0] ?? '');

  useEffect(() => {
    const list = key.split('|').filter(Boolean);
    if (!list.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-24% 0px -58% 0px', threshold: [0, 0.12, 0.3, 0.55, 0.8, 1] }
    );

    list.forEach((id) => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });

    return () => observer.disconnect();
  }, [key]);

  return active;
}
