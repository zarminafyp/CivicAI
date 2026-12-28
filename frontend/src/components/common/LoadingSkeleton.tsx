import { cn } from '@/utils';

interface LoadingSkeletonProps {
  variant?: 'card' | 'table' | 'lines';
  count?: number;
  className?: string;
}

export function LoadingSkeleton({
  variant = 'lines',
  count = 3,
  className,
}: LoadingSkeletonProps) {
  if (variant === 'card') {
    return (
      <div className={cn('grid gap-4 sm:grid-cols-2 lg:grid-cols-4', className)}>
        {Array.from({ length: count }).map((_, index) => (
          <div
            key={index}
            className="animate-pulse rounded-2xl border border-civic-border bg-civic-card p-5"
          >
            <div className="h-3 w-24 rounded bg-civic-surface" />
            <div className="mt-4 h-7 w-16 rounded bg-civic-surface" />
            <div className="mt-3 h-2.5 w-32 rounded bg-civic-bg-secondary" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div
        className={cn(
          'animate-pulse overflow-hidden rounded-2xl border border-civic-border bg-civic-card p-5',
          className,
        )}
      >
        <div className="mb-4 h-4 w-48 rounded bg-civic-surface" />
        <div className="space-y-3">
          {Array.from({ length: count }).map((_, index) => (
            <div key={index} className="h-11 w-full rounded-xl bg-civic-bg-secondary" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={cn('animate-pulse space-y-3', className)}>
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="h-4 w-full rounded bg-civic-surface" />
      ))}
    </div>
  );
}
