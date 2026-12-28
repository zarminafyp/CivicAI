import { BarChart3, Clock, Gauge, MapPin } from 'lucide-react';
import { Card, StatusBadge } from '@/components/common';
import { resolvePriorityAssessment } from '@/services/api';
import type { Complaint } from '@/types';
import { formatDisplayDateTime, PRIORITY_LABELS } from '@/utils';

interface PriorityIntelligenceCardProps {
  complaint: Complaint;
  audience?: 'citizen' | 'officer' | 'admin';
}

export function PriorityIntelligenceCard({
  complaint,
  audience = 'citizen',
}: PriorityIntelligenceCardProps) {
  const assessment = resolvePriorityAssessment(complaint);
  const level = assessment.level;
  const shapFeatures = assessment.shap_contributions ?? [];
  const hasRealShap = shapFeatures.length > 0 && assessment.is_placeholder === false;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b4d64f] bg-[#C9E76A]/35 text-[#123B32]">
            <Gauge className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-civic-text sm:text-base">
              Priority &amp; Area Recurrence
            </h2>
            <p className="text-[11px] text-civic-muted">
              {audience === 'citizen'
                ? 'Severity level and local report patterns'
                : 'Priority prediction integration container (severity + nearby recurring reports)'}
            </p>
          </div>
        </div>
        {level ? (
          <StatusBadge priority={level} />
        ) : (
          <StatusBadge label="Priority: Pending Assessment" tone="neutral" />
        )}
      </div>

      <div className="grid gap-3 rounded-xl border border-civic-border bg-civic-bg-secondary p-4 text-xs sm:grid-cols-3">
        <div>
          <p className="text-civic-muted">Priority Level</p>
          <p className="mt-1 font-display text-sm font-bold text-civic-text">
            {level ? PRIORITY_LABELS[level] : 'Pending'}
          </p>
          {complaint.is_priority_overridden && (
            <span className="mt-1 inline-block text-[10px] font-semibold text-civic-copper-light">
              Updated by municipal supervisor
            </span>
          )}
        </div>

        <div>
          <p className="flex items-center gap-1 text-civic-muted">
            <MapPin className="h-3.5 w-3.5 text-civic-copper" aria-hidden="true" />
            Related Area Reports
          </p>
          <p className="mt-1 font-display text-sm font-bold text-civic-text">
            {typeof assessment.related_area_complaints_count === 'number'
              ? `${assessment.related_area_complaints_count} nearby report${assessment.related_area_complaints_count === 1 ? '' : 's'}`
              : 'Not yet calculated'}
          </p>
          {typeof assessment.recurrence_radius_km === 'number' && (
            <p className="mt-0.5 text-[10px] text-civic-muted">
              Within {assessment.recurrence_radius_km} km window
            </p>
          )}
        </div>

        <div>
          <p className="flex items-center gap-1 text-civic-muted">
            <Clock className="h-3.5 w-3.5 text-civic-sage" aria-hidden="true" />
            Last Priority Assessment
          </p>
          <p className="mt-1 text-xs font-semibold text-civic-text">
            {assessment.assessed_at
              ? formatDisplayDateTime(assessment.assessed_at)
              : 'Awaiting model assessment'}
          </p>
        </div>
      </div>

      {assessment.reason ? (
        <div className="rounded-xl border border-[#b4d64f] bg-[#C9E76A]/25 p-3.5 text-xs">
          <p className="font-semibold text-[#123B32]">Assessment Reason</p>
          <p className="mt-1 leading-relaxed text-civic-text">{assessment.reason}</p>
        </div>
      ) : (
        <p className="text-xs leading-relaxed text-civic-muted">
          {audience === 'citizen'
            ? 'Priority explanations and nearby recurring report counts appear automatically when available from municipal review.'
            : 'Automated priority prediction (XGBoost) and nearby area recurrence scoring are awaiting backend model integration. Individual complaints remain preserved separately without auto-merging.'}
        </p>
      )}

      {/* Internal Future SHAP Explainability Container (Officer & Admin only) */}
      {audience !== 'citizen' && (
        <div className="rounded-xl border border-dashed border-civic-border bg-civic-bg p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-civic-sage">
              <BarChart3 className="h-3.5 w-3.5 text-civic-copper" aria-hidden="true" />
              Feature Explanation (Future SHAP Integration)
            </span>
            <StatusBadge
              label={hasRealShap ? 'SHAP Active' : 'Awaiting SHAP Integration'}
              tone={hasRealShap ? 'success' : 'neutral'}
            />
          </div>

          {hasRealShap ? (
            <div className="mt-3 space-y-2">
              {shapFeatures.map((item) => (
                <div key={item.feature} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-civic-text">{item.label}</span>
                    <span
                      className={
                        item.direction === 'increases'
                          ? 'font-mono text-civic-copper-light'
                          : 'font-mono text-civic-sage'
                      }
                    >
                      {item.direction === 'increases' ? '+' : '-'}
                      {Math.abs(item.impact).toFixed(2)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-civic-surface">
                    <div
                      className={
                        item.direction === 'increases'
                          ? 'h-full rounded-full bg-civic-copper'
                          : 'h-full rounded-full bg-civic-accent'
                      }
                      style={{
                        width: `${Math.min(100, Math.max(8, Math.abs(item.impact) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-[11px] leading-relaxed text-civic-muted">
              Ready to render XGBoost SHAP feature weights (severity indicators, nearby recurrence counts, and image evidence) once the trained backend model returns{' '}
              <code className="font-mono text-civic-sage">priority_assessment.shap_contributions</code>.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
