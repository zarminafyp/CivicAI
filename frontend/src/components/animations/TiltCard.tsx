import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';
import { type MouseEvent, type ReactNode, useEffect, useState } from 'react';
import { cn } from '@/utils';

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  maxTiltDeg?: number;
  glowColor?: string;
  onClick?: () => void;
}

export function TiltCard({
  children,
  className,
  maxTiltDeg = 6,
  glowColor = 'rgba(116, 140, 120, 0.22)',
  onClick,
}: TiltCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const [canHoverTilt, setCanHoverTilt] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setCanHoverTilt(mql.matches && !prefersReducedMotion);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, [prefersReducedMotion]);

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const mouseX = useMotionValue(50);
  const mouseY = useMotionValue(50);
  const glowOpacity = useMotionValue(0);

  const rotateX = useSpring(rawRotateX, { stiffness: 240, damping: 24, mass: 0.6 });
  const rotateY = useSpring(rawRotateY, { stiffness: 240, damping: 24, mass: 0.6 });
  const spotlight = useMotionTemplate`radial-gradient(280px circle at ${mouseX}% ${mouseY}%, ${glowColor}, transparent 75%)`;

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!canHoverTilt) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    mouseX.set(px * 100);
    mouseY.set(py * 100);
    rawRotateX.set((0.5 - py) * maxTiltDeg * 2);
    rawRotateY.set((px - 0.5) * maxTiltDeg * 2);
    glowOpacity.set(1);
  };

  const handleMouseLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    glowOpacity.set(0);
  };

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      whileHover={canHoverTilt ? { y: -4 } : undefined}
      transition={{ duration: 0.2 }}
      style={
        canHoverTilt
          ? {
              perspective: 1000,
              rotateX,
              rotateY,
              transformStyle: 'preserve-3d',
            }
          : undefined
      }
      className={cn('relative will-change-transform', className)}
    >
      {canHoverTilt && (
        <motion.div
          aria-hidden="true"
          style={{
            background: spotlight,
            opacity: glowOpacity,
          }}
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] transition-opacity duration-200"
        />
      )}
      {children}
    </motion.div>
  );
}
