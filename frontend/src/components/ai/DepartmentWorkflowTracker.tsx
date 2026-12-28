import { AlertTriangle, Building2, CheckCircle2, Clock } from 'lucide-react';
import { Card, StatusBadge } from '@/components/common';
import { resolveDepartmentRoutingSnapshot } from '@/services/api';
import type { Complaint } from '@/types';
import { cn, formatDisplayDateTime } from '@/utils';

interface DepartmentWorkflowTrackerProps {
  complaint: Complaint;
  audience?: 'citizen' | 'officer' | 'admin';
}

export function DepartmentWorkflowTracker({
  complaint,
  audience = 'citizen',
}: DepartmentWorkflowTrackerProps) {
  const snapshot = resolveDepartmentRoutingSnapshot(complaint);
  const isAssigned = Boolean(snapshot.assignedDepartmentName);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-civic-accent/40 bg-civic-accent/15 text-civic-sage">
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-civic-text sm:text-base">
              Automatic Department Routing
            </h2>
            <p className="text-[11px] text-civic-muted">
              {audience === 'citizen'
                ? 'Department assignment is handled automatically by the platform'
                : 'Separates citizen category, AI suggestion, automated department mapping, and human review'}
            </p>
          </div>
        </div>
        <StatusBadge
          label={
            isAssigned
              ? 'Department Assigned'
              : snapshot.requiresHumanReview
                ? 'Human Review Queued'
                : 'Department Assignment: Processing'
          }
          tone={isAssigned ? 'success' : snapshot.requiresHumanReview ? 'burgundy' : 'copper'}
          dot
        />
      </div>

      {/* 5-Stage Visual Routing Progress */}
      <div className="grid gap-2 sm:grid-cols-5">
        {snapshot.steps.map((step, index) => (
          <div
            key={step.key}
            className={cn(
              'rounded-xl border p-3 transition-colors',
              step.completed
                ? 'border-civic-accent/45 bg-civic-surface text-civic-text'
                : step.active
                  ? 'border-[#b4d64f] bg-[#C9E76A]/35 text-[#123B32]'
                  : 'border-civic-border bg-civic-bg-secondary/70 text-civic-muted',
            )}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-mono text-[10px] font-bold">0{index + 1}</span>
              {step.completed ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-civic-sage" aria-hidden="true" />
              ) : (
                <Clock className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
              )}
            </div>
            <p className="mt-1.5 text-[11px] font-semibold leading-snug">{step.label}</p>
          </div>
        ))}
      </div>

      {/* Separated Classification & Assignment Breakdown */}
      <div className="grid gap-3 rounded-xl border border-civic-border bg-civic-bg-secondary p-3.5 text-xs sm:grid-cols-3">
        <div>
          <p className="text-civic-muted">Reported Issue Category</p>
          <p className="mt-0.5 font-semibold text-civic-text">
            {snapshot.citizenCategoryLabel}
          </p>
        </div>
        <div>
          <p className="text-civic-muted">
            {audience === 'citizen' ? 'Automated Category Check' : 'AI-Predicted Category'}
          </p>
          <p className="mt-0.5 font-semibold text-civic-sage">
            {snapshot.aiPredictedCategoryLabel ?? 'Pending analysis'}
          </p>
        </div>
        <div>
          <p className="text-civic-muted">Assigned Department</p>
          <p className="mt-0.5 font-semibold text-[#123B32]">
            {snapshot.assignedDepartmentName ?? 'Department Assignment: Processing'}
          </p>
          {snapshot.assignedAt && (
            <p className="mt-0.5 text-[10px] text-civic-muted">
              Confirmed {formatDisplayDateTime(snapshot.assignedAt)}
            </p>
          )}
        </div>
      </div>

      {snapshot.requiresHumanReview && (
        <div className="flex items-start gap-2 rounded-xl border border-[#D4A451]/45 bg-[#FEF7E6] p-3 text-xs text-[#7A5310]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B37A1E]" aria-hidden="true" />
          <p>
            {audience === 'citizen'
              ? 'Your report has been queued for authorized staff review to ensure it reaches the right municipal department.'
              : 'Low classification confidence detected — flagged for authorized Admin department review rather than unreliable auto-assignment.'}
          </p>
        </div>
      )}
    </Card>
  );
}
