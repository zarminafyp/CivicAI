import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { type ReactNode, useEffect, useRef } from 'react';

gsap.registerPlugin(ScrollTrigger);

interface ScrollRevealProps {
  children: ReactNode;
  y?: number;
  duration?: number;
  delay?: number;
  parallax?: boolean;
  className?: string;
}

/**
 * GSAP ScrollTrigger wrapper for editorial storytelling and subtle parallax motion.
 * Automatically disables motion when prefers-reduced-motion is enabled.
 */
export function ScrollReveal({
  children,
  y = 32,
  duration = 0.85,
  delay = 0,
  parallax = false,
  className,
}: ScrollRevealProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    const ctx = gsap.context(() => {
      if (parallax) {
        gsap.fromTo(
          element,
          { y: -16 },
          {
            y: 16,
            ease: 'none',
            scrollTrigger: {
              trigger: element,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true,
            },
          },
        );
      } else {
        gsap.fromTo(
          element,
          { autoAlpha: 0, y },
          {
            autoAlpha: 1,
            y: 0,
            duration,
            delay,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: element,
              start: 'top 86%',
              once: true,
            },
          },
        );
      }
    }, element);

    return () => ctx.revert();
  }, [delay, duration, parallax, y]);

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}
