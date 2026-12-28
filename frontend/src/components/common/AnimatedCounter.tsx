import { useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

export interface AnimatedCounterProps {
  target?: number;
  value?: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
}

export function AnimatedCounter({
  target,
  value,
  suffix = '',
  prefix = '',
  durationMs = 700,
}: AnimatedCounterProps) {
  const finalTarget = target ?? value ?? 0;
  const ref = useRef<HTMLSpanElement | null>(null);
  const isInView = useInView(ref, { once: true });
  const prefersReducedMotion = useReducedMotion();
  const [animatedValue, setAnimatedValue] = useState(finalTarget);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (prefersReducedMotion || hasAnimatedRef.current) return;

    const checkVisible = () => {
      const el = ref.current;
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      return rect.top < window.innerHeight + 80 && rect.bottom >= 0;
    };

    if (!isInView && !checkVisible()) return;

    hasAnimatedRef.current = true;
    let frameId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedValue(Math.round(finalTarget * eased));

      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [durationMs, finalTarget, isInView, prefersReducedMotion]);

  const valueToShow = prefersReducedMotion ? finalTarget : animatedValue;

  return (
    <span ref={ref}>
      {prefix}
      {valueToShow.toLocaleString()}
      {suffix}
    </span>
  );
}
