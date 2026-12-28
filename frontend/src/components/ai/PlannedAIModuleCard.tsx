import { Brain, CheckCircle2, CopyCheck, Eye, Gauge, MapPinned } from 'lucide-react';
import { TiltCard } from '@/components/animations';
import { StatusBadge } from '@/components/common';
import type { PlannedAICapability, PlannedAITechnology } from '@/types';

const TECH_ICON_MAP: Record<PlannedAITechnology, typeof Brain> = {
  'XLM-RoBERTa': Brain,
  'E5 v2.1': CopyCheck,
  DBSCAN: MapPinned,
  XGBoost: Gauge,
  YOLO: Eye,
};

interface PlannedAIModuleCardProps {
  capability: PlannedAICapability;
  compact?: boolean;
}

export function PlannedAIModuleCard({ capability, compact = false }: PlannedAIModuleCardProps) {
  const Icon = TECH_ICON_MAP[capability.technology] ?? Brain;
  const isIntegrated = capability.status === 'integrated';

  return (
    <TiltCard
      maxTiltDeg={5}
      glowColor={isIntegrated ? 'rgba(116, 140, 120, 0.24)' : 'rgba(183, 123, 73, 0.22)'}
      className="flex h-full flex-col justify-between rounded-2xl border border-civic-border bg-civic-card p-5 shadow-sm transition-colors hover:border-civic-accent"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-civic-border bg-civic-surface text-civic-sage">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <StatusBadge
            label={isIntegrated ? 'Integrated' : 'Pending Verification'}
            tone={isIntegrated ? 'success' : 'copper'}
          />
        </div>

        <p className="mt-4 font-mono text-[11px] font-semibold uppercase tracking-wider text-civic-copper-light">
          {capability.technology}
        </p>
        <h3 className="mt-1 font-display text-base font-bold text-civic-text">
          {capability.title}
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-civic-muted sm:text-[13px]">
          {capability.purpose}
        </p>
      </div>

      {!compact && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-civic-border bg-civic-bg-secondary px-3 py-2 text-[11px] text-civic-muted">
          <CheckCircle2
            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
              isIntegrated ? 'text-civic-accent' : 'text-civic-copper'
            }`}
            aria-hidden="true"
          />
          <span>{capability.details}</span>
        </div>
      )}
    </TiltCard>
  );
}
