import type { ComplaintPriority, ComplaintStatus, DuplicateReviewStatus, UserRole } from '@/types';
import { cn, DUPLICATE_STATUS_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '@/utils';

type BadgeTone =
  | 'sage'
  | 'copper'
  | 'champagne'
  | 'burgundy'
  | 'teal'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'neutral';

const TONE_MAP: Record<BadgeTone, string> = {
  teal: 'border-[#16866A]/25 bg-[#DFEAE0] text-[#123B32]',
  sage: 'border-[#16866A]/25 bg-[#DFEAE0] text-[#123B32]',
  accent: 'border-[#16866A]/30 bg-[#16866A]/12 text-[#123B32]',
  champagne: 'border-[#b4d64f] bg-[#C9E76A]/45 text-[#123B32]',
  copper: 'border-[#b4d64f] bg-[#C9E76A]/40 text-[#123B32]',
  burgundy: 'border-[#B42334]/35 bg-[#FEECEE] text-[#991B2B]',
  success: 'border-[#16866A]/35 bg-[#DFEAE0] text-[#123B32]',
  warning: 'border-[#D4A451]/45 bg-[#FEF7E6] text-[#7A5310]',
  danger: 'border-[#B42334]/40 bg-[#FEECEE] text-[#991B2B]',
  neutral: 'border-civic-border bg-civic-elevated text-civic-muted',
};

const STATUS_TONE: Record<string, BadgeTone> = {
  submitted: 'sage',
  under_review: 'champagne',
  assigned: 'teal',
  in_progress: 'champagne',
  resolved: 'success',
  closed: 'neutral',
  reopened: 'burgundy',
  rejected_by_officer: 'danger',
};

const PRIORITY_TONE: Record<ComplaintPriority, BadgeTone> = {
  low: 'neutral',
  medium: 'sage',
  high: 'champagne',
  critical: 'burgundy',
};

interface StatusBadgeProps {
  label?: string;
  status?: ComplaintStatus | string;
  priority?: ComplaintPriority | null;
  duplicateStatus?: DuplicateReviewStatus;
  role?: UserRole;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}

export function StatusBadge({
  label,
  status,
  priority,
  duplicateStatus,
  role,
  tone,
  dot = false,
  className,
}: StatusBadgeProps) {
  let resolvedTone: BadgeTone = tone ?? 'neutral';
  let resolvedLabel = label ?? '';

  if (status) {
    resolvedTone = tone ?? STATUS_TONE[status] ?? 'neutral';
    resolvedLabel = label ?? STATUS_LABELS[status] ?? status;
  } else if (priority) {
    resolvedTone = tone ?? PRIORITY_TONE[priority];
    resolvedLabel = label ?? `${PRIORITY_LABELS[priority]} Priority`;
  } else if (duplicateStatus) {
    resolvedTone =
      tone ??
      (duplicateStatus === 'confirmed_duplicate'
        ? 'burgundy'
        : duplicateStatus === 'dismissed'
          ? 'neutral'
          : 'champagne');
    resolvedLabel = label ?? DUPLICATE_STATUS_LABELS[duplicateStatus];
  } else if (role) {
    resolvedTone =
      tone ?? (role === 'admin' ? 'burgundy' : role === 'officer' ? 'teal' : 'champagne');
    resolvedLabel = label ?? role.charAt(0).toUpperCase() + role.slice(1);
  }

  if (!resolvedLabel && !dot) {
    return null;
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap',
        TONE_MAP[resolvedTone],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {resolvedLabel}
    </span>
  );
}
