import type { ReactNode } from 'react';
import { cn } from '@/utils';

interface CardProps {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const PADDING_MAP = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-7',
} as const;

export function Card({
  children,
  className,
  padding = 'md',
  interactive = false,
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-white/80 bg-white/82 shadow-[0_8px_28px_-6px_rgba(18,59,50,0.08)] ring-1 ring-[#123B32]/[0.07] backdrop-blur-md transition-all duration-200',
        PADDING_MAP[padding],
        interactive &&
          'hover:-translate-y-0.5 hover:bg-white/94 hover:ring-[#16866A]/35 hover:shadow-[0_14px_34px_-8px_rgba(18,59,50,0.14)]',
        className,
      )}
    >
      {children}
    </div>
  );
}
