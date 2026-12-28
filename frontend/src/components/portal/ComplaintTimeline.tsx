import { motion } from 'framer-motion';
import { CheckCircle2, Clock } from 'lucide-react';
import { EmptyState, StatusBadge } from '@/components/common';
import type { Complaint, ComplaintHistoryEntry, ComplaintStatus } from '@/types';
import { cn, formatDisplayDateTime } from '@/utils';

const GENERIC_STAGES: Array<{ key: ComplaintStatus; label: string }> = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
];

function getStageIndex(status?: ComplaintStatus): number {
  if (!status) return -1;
  if (status === 'closed') return 4;
  if (status === 'reopened') return 1;
  return GENERIC_STAGES.findIndex((s) => s.key === status);
}

interface ComplaintTimelineProps {
  entries?: ComplaintHistoryEntry[];
  currentStatus?: ComplaintStatus;
  complaint?: Complaint;
  hasFeedback?: boolean;
}

export function ComplaintTimeline({
  entries = [],
  currentStatus,
  complaint,
  hasFeedback = false,
}: ComplaintTimelineProps) {
  const activeStageIndex = getStageIndex(currentStatus);

  const sevenStages = complaint
    ? [
        {
          label: '1. Complaint Submitted',
          done: true,
        },
        {
          label: '2. Complaint Analysed',
          done:
            Boolean(
              complaint.ai_text_analysis?.status === 'completed' &&
                complaint.ai_text_analysis?.is_placeholder === false,
            ) ||
            Boolean(complaint.department_id) ||
            complaint.status !== 'submitted',
        },
        {
          label: '3. Department Assigned',
          done: Boolean(complaint.department_id || complaint.department?.name),
        },
        {
          label: '4. Officer Assigned',
          done:
            Boolean(complaint.assigned_officer_id || complaint.assigned_officer?.full_name) ||
            complaint.status === 'assigned' ||
            complaint.status === 'in_progress' ||
            complaint.status === 'resolved' ||
            complaint.status === 'closed',
        },
        {
          label: '5. Work In Progress',
          done:
            complaint.status === 'in_progress' ||
            complaint.status === 'resolved' ||
            complaint.status === 'closed',
        },
        {
          label: '6. Complaint Resolved',
          done: complaint.status === 'resolved' || complaint.status === 'closed',
        },
        {
          label: '7. Citizen Feedback',
          done: hasFeedback,
        },
      ]
    : null;

  return (
    <div className="space-y-5">
      {sevenStages ? (
        <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-4">
          <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-civic-sage">
            Verified Status Progression
          </p>
          <ol className="space-y-2.5">
            {sevenStages.map((stage, idx) => (
              <li key={stage.label} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold',
                      stage.done
                        ? 'border-civic-accent bg-civic-accent text-civic-bg'
                        : 'border-civic-border bg-civic-card text-civic-muted',
                    )}
                  >
                    {stage.done ? <CheckCircle2 className="h-3 w-3" /> : idx + 1}
                  </span>
                  <span className={stage.done ? 'font-semibold text-civic-text' : 'text-civic-muted'}>
                    {stage.label}
                  </span>
                </div>
                <span
                  className={cn(
                    'text-[10px] font-semibold',
                    stage.done ? 'text-civic-sage' : 'text-civic-muted/75',
                  )}
                >
                  {stage.done ? 'Confirmed' : 'Pending'}
                </span>
              </li>
            ))}
          </ol>

          {currentStatus === 'rejected_by_officer' && (
            <p className="mt-3 text-xs font-medium text-[#B42334]">
              Marked Rejected by Officer — review status history below.
            </p>
          )}
          {currentStatus === 'reopened' && (
            <p className="mt-3 text-xs font-medium text-civic-copper-light">
              Reopened for additional inspection.
            </p>
          )}
        </div>
      ) : (
        currentStatus && (
          <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-4">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-civic-sage">
              Verified Status Progression
            </p>
            <div className="mb-3 flex items-center gap-1">
              {GENERIC_STAGES.map((stage, idx) => {
                const reached = activeStageIndex >= idx;
                const isCurrent = GENERIC_STAGES[activeStageIndex]?.key === stage.key;
                return (
                  <div
                    key={stage.key}
                    className={cn(
                      'flex items-center gap-1',
                      idx < GENERIC_STAGES.length - 1 ? 'flex-1' : 'shrink-0',
                    )}
                  >
                    <span
                      title={stage.label}
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold',
                        reached
                          ? 'border-civic-accent bg-civic-accent text-civic-bg'
                          : 'border-civic-border bg-civic-card text-civic-muted',
                        isCurrent && 'ring-2 ring-civic-copper/50',
                      )}
                    >
                      {reached ? <CheckCircle2 className="h-3 w-3" /> : idx + 1}
                    </span>
                    {idx < GENERIC_STAGES.length - 1 && (
                      <div
                        className={cn(
                          'h-0.5 flex-1 rounded-full',
                          activeStageIndex > idx ? 'bg-civic-accent' : 'bg-civic-border',
                        )}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {GENERIC_STAGES.map((stage, idx) => {
                const reached = activeStageIndex >= idx;
                const isCurrent = GENERIC_STAGES[activeStageIndex]?.key === stage.key;
                return (
                  <span
                    key={stage.key}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold leading-tight',
                      isCurrent
                        ? 'border-civic-copper/60 bg-civic-copper/15 text-civic-copper-light'
                        : reached
                          ? 'border-civic-accent/40 bg-civic-accent/10 text-civic-text'
                          : 'border-civic-border bg-civic-card text-civic-muted/80',
                    )}
                  >
                    <span>{idx + 1}.</span>
                    <span>{stage.label}</span>
                  </span>
                );
              })}
            </div>
            {currentStatus === 'rejected_by_officer' && (
              <p className="mt-2.5 text-xs font-medium text-[#B42334]">
                Marked Rejected by Officer — review audit history below.
              </p>
            )}
            {currentStatus === 'reopened' && (
              <p className="mt-2.5 text-xs font-medium text-civic-copper-light">
                Reopened for additional inspection.
              </p>
            )}
          </div>
        )
      )}

      {entries.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-5 w-5" />}
          title="No History Events Returned"
          description="Detailed audit events will appear here once backend activity is recorded."
        />
      ) : (
        <ol className="relative space-y-5 border-l border-civic-border pl-5">
          {entries.map((entry, idx) => (
            <motion.li
              key={entry.id}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.04 }}
              className="relative"
            >
              <span
                className="absolute -left-[25px] top-1 flex h-2.5 w-2.5 rounded-full bg-civic-copper ring-4 ring-civic-card"
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-center gap-2">
                {entry.new_value ? (
                  <StatusBadge status={entry.new_value} />
                ) : (
                  <StatusBadge label={entry.action_type.replace(/_/g, ' ')} tone="accent" />
                )}
                <span className="font-mono text-[11px] text-civic-muted">
                  {formatDisplayDateTime(entry.created_at)}
                </span>
              </div>
              {entry.remarks && (
                <p className="mt-1.5 text-xs leading-relaxed text-civic-muted">{entry.remarks}</p>
              )}
            </motion.li>
          ))}
        </ol>
      )}
    </div>
  );
}
