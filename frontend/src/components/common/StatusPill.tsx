import type { ReactNode } from 'react';
import { cn } from '@/utils';

type StatusTone = 'accent' | 'copper' | 'neutral';

interface StatusPillProps {
  children: ReactNode;
  tone?: StatusTone;
  className?: string;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  accent: 'border-civic-accent/40 bg-civic-accent/15 text-civic-sage',
  copper: 'border-civic-copper/40 bg-civic-copper/15 text-civic-copper-light',
  neutral: 'border-civic-border bg-civic-surface text-civic-muted',
};

export function StatusPill({ children, tone = 'neutral', className }: StatusPillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
