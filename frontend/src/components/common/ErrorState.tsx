import { AlertTriangle, RefreshCw, ServerOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/utils';
import { Button } from './Button';

interface ErrorStateProps {
  title?: string;
  message: string;
  isBackendUnavailable?: boolean;
  onRetry?: () => void;
  action?: ReactNode;
  className?: string;
}

export function ErrorState({
  title,
  message,
  isBackendUnavailable = false,
  onRetry,
  action,
  className,
}: ErrorStateProps) {
  const Icon = isBackendUnavailable ? ServerOff : AlertTriangle;

  return (
    <div
      role="alert"
      className={cn(
        'rounded-2xl border border-civic-copper/35 bg-civic-card p-5 shadow-sm',
        className,
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-civic-copper/35 bg-civic-copper/15 text-civic-copper-light">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="flex-1">
          <h3 className="font-display text-base font-bold text-civic-text">
            {title ?? (isBackendUnavailable ? 'Backend Service Unavailable' : 'Unable to Load Data')}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-civic-muted sm:text-sm">{message}</p>
          {(onRetry || action) && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {onRetry && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onRetry}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Retry Request
                </Button>
              )}
              {action}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
