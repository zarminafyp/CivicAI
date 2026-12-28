import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { PageTransition } from '@/components/common';

export function RootLayout() {
  const { pathname, state } = useLocation();
  const scrollTargetId =
    state && typeof state === 'object' && 'scrollTo' in state
      ? String((state as { scrollTo?: string }).scrollTo || '')
      : '';

  useEffect(() => {
    if (scrollTargetId) {
      const target = document.getElementById(scrollTargetId);
      if (target) {
        setTimeout(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, scrollTargetId]);

  return (
    <PageTransition key={pathname}>
      <Outlet />
    </PageTransition>
  );
}
