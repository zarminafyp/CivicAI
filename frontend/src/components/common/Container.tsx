import type { ReactNode } from 'react';
import { cn } from '@/utils';

interface ContainerProps {
  children: ReactNode;
  className?: string;
  size?: 'default' | 'narrow' | 'wide';
}

export function Container({ children, className, size = 'default' }: ContainerProps) {
  const widthClass =
    size === 'narrow' ? 'max-w-4xl' : size === 'wide' ? 'max-w-[1400px]' : 'max-w-7xl';

  return (
    <div className={cn('mx-auto w-full px-4 sm:px-6 lg:px-8', widthClass, className)}>
      {children}
    </div>
  );
}
