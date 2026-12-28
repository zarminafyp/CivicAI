import type { ReactNode } from 'react';
import { cn, formatAnalyticsNumber } from '@/utils';

interface KpiStatCardProps {
  label: string;
  value: number | null | undefined;
  suffix?: string;
  helper?: string;
  icon: ReactNode;
  accent?: 'accent' | 'copper' | 'sage' | 'blue' | 'maroon' | 'success' | 'warning' | 'neutral';
}

const ACCENT_MAP: Record<NonNullable<KpiStatCardProps['accent']>, string> = {
  accent: 'border-[#16866A]/20 bg-[#DFEAE0] text-[#123B32]',
  blue: 'border-[#16866A]/20 bg-[#DFEAE0] text-[#123B32]',
  copper: 'border-[#b4d64f] bg-[#C9E76A]/40 text-[#123B32]',
  maroon: 'border-[#B42334]/25 bg-[#FEECEE] text-[#991B2B]',
  warning: 'border-[#b4d64f] bg-[#C9E76A]/40 text-[#123B32]',
  sage: 'border-[#16866A]/20 bg-[#DFEAE0] text-[#123B32]',
  success: 'border-[#16866A]/25 bg-[#DFEAE0] text-[#123B32]',
  neutral: 'border-civic-border bg-civic-elevated text-civic-muted',
};

export function KpiStatCard({
  label,
  value,
  suffix = '',
  helper,
  icon,
  accent = 'accent',
}: KpiStatCardProps) {
  return (
    <div className="rounded-2xl border border-white/80 bg-white/82 p-4.5 shadow-[0_8px_24px_-6px_rgba(18,59,50,0.08)] ring-1 ring-[#123B32]/[0.07] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/95 hover:ring-[#16866A]/35 hover:shadow-[0_14px_30px_-8px_rgba(18,59,50,0.13)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-civic-muted">
            {label}
          </p>
          <p className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-civic-text sm:text-[1.75rem]">
            {formatAnalyticsNumber(value, suffix)}
          </p>
        </div>
        <span
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-xs backdrop-blur-xs',
            ACCENT_MAP[accent],
          )}
        >
          {icon}
        </span>
      </div>
      {helper && <p className="mt-2 text-xs text-civic-muted/85">{helper}</p>}
    </div>
  );
}
