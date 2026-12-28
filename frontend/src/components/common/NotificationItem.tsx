import { Bell, Check, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { NotificationItemData } from '@/types';
import { cn, formatDisplayDateTime } from '@/utils';

interface NotificationItemProps {
  item: NotificationItemData;
  onMarkRead?: (id: number | string) => void;
  onOpenComplaint?: (complaintId: number | string) => void;
}

export function NotificationItem({
  item,
  onMarkRead,
  onOpenComplaint,
}: NotificationItemProps) {
  const Icon =
    item.severity === 'success'
      ? CheckCircle2
      : item.severity === 'alert' || item.severity === 'warning'
        ? ShieldAlert
        : item.severity === 'info'
          ? Info
          : Bell;

  return (
    <div
      className={cn(
        'flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-colors sm:flex-row sm:items-center',
        item.is_read
          ? 'border-civic-border bg-civic-card'
          : 'border-civic-copper/45 bg-civic-surface',
      )}
    >
      <div className="flex items-start gap-3.5">
        <span
          className={cn(
            'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
            item.is_read
              ? 'border border-civic-border bg-civic-bg-secondary text-civic-muted'
              : 'bg-civic-copper text-civic-bg',
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-bold text-civic-text">{item.title}</h4>
            {!item.is_read && (
              <span className="rounded-full bg-civic-copper/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-civic-copper-light">
                Unread
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-civic-muted sm:text-sm">{item.message}</p>
          <p className="mt-1.5 text-xs text-civic-muted/70">
            {formatDisplayDateTime(item.created_at)}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {item.complaint_id && onOpenComplaint && (
          <button
            type="button"
            onClick={() => onOpenComplaint(item.complaint_id!)}
            className="cursor-pointer rounded-lg border border-civic-border bg-civic-bg-secondary px-3 py-1.5 text-xs font-semibold text-civic-sage transition-colors hover:border-civic-accent hover:text-civic-text"
          >
            View Case
          </button>
        )}
        {!item.is_read && onMarkRead && (
          <button
            type="button"
            onClick={() => onMarkRead(item.id)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-civic-border bg-civic-elevated px-3 py-1.5 text-xs font-semibold text-civic-text transition-colors hover:border-civic-sage"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Mark Read
          </button>
        )}
      </div>
    </div>
  );
}
